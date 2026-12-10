"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {createHandler,validateSnapshot}=require("./live-agent.cjs");
const base="https://test.example.org";
const fixture={symbol:"INFY",benchmark:"NIFTY 50",kind:"historical-eod",source:"Test fixture, synthetic",license:"Not production data",sourceUrl:base+"/test-fixture",rows:
 ["2026-10-28","2026-10-29","2026-10-30","2026-11-02","2026-11-03","2026-11-04"].map((date,i)=>({date,infy:1500+i*9,nifty50:25000+i*15}))};
const config={GROQ_API_KEY:"test-key",SIGNAL_JUDGE_CODE:"test-access-code-0000",SIGNAL_DATA_RIGHTS_CONFIRMED:"yes",SIGNAL_AUTHORIZED_CLOSES_JSON:JSON.stringify(fixture)};
const req=(fields={})=>new Request(base+"/api/authorized-review",{
 method:"POST",headers:{"Origin":base,"Content-Type":"application/json","X-Signal-Judge-Code":config.SIGNAL_JUDGE_CODE,...fields.headers},
 body:fields.body??"{}"});
const result=(value)=>Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(value)}}]});
test("real agent mode fails closed when either server secret is absent",async()=>{
 for(const missing of ["GROQ_API_KEY","SIGNAL_JUDGE_CODE"]){
  const handler=createHandler(x=>x===missing?undefined:config[x],()=>assert.fail("No provider call expected."));
  const status=await handler(new Request(base+"/api/status"));
  assert.equal((await status.json()).authorizedReady,false);
  assert.equal((await handler(req())).status,503);
 }
});
test("rejects invalid window and non-HTTPS provenance",()=>{
 for(const bad of [{...fixture,sourceUrl:"http://a.example.org/market"},{...fixture,rows:[...fixture.rows.slice(0,5),fixture.rows[0]]},{...fixture,rows:fixture.rows.slice(0,5)}]){
  assert.throws(()=>validateSnapshot(JSON.stringify(bad),"yes"));
 }
});
test("rejects unauthenticated requests, other origins and unexpected payloads before provider call",async()=>{
 const handler=createHandler(x=>config[x],()=>assert.fail("No provider call expected."));
 assert.equal((await handler(req({headers:{Origin:"https://other.example.org"}}))).status,403);
 assert.equal((await handler(req({headers:{"X-Signal-Judge-Code":"invalid"}}))).status,401);
 assert.equal((await handler(req({body:JSON.stringify({scenario:"invalid"})}))).status,400);
 assert.equal((await handler(req({body:"x".repeat(80)}))).status,413);
});
test("invokes three distinct reviews and one judge via the Groq contract with derived data only",async()=>{
 const calls=[];
 const handler=createHandler(x=>config[x],(url,config0)=>{
  assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");
  const p=JSON.parse(config0.body);
  calls.push(p);
  assert.equal(p.model,"openai/gpt-oss-20b");
  assert.equal(p.response_format.json_schema.strict,true);
  const shape=p.response_format.json_schema.schema.properties;
  if (shape.include) return result({include:[0,1,2]});
  return result({stance:"constructive",citations:[shape.citations.items.enum[0]]});
 });
 const response=await handler(req()); assert.equal(response.status,200);
 const out=await response.json();
 assert.equal(calls.length,4);assert.equal(out.reviewers.length,3);assert.equal(out.mode,"authorized-historical");
 assert.equal(new Set(calls.slice(0,3).map(p=>p.messages[0].content)).size,3);
 assert.match(calls[1].messages[1].content,/percentage points/);
 assert.doesNotMatch(JSON.stringify(calls),/1500|25000|test-key|test-access-code|https:\/\/test.example/);
 assert.match(out.evidence.find(x=>x.id==="M-02").locator,/six aligned close dates/);
 assert.equal(out.asOf,"2026-11-04");
});
test("provider failure does not invent a forecast",async()=>{
 const handler=createHandler(x=>config[x],()=>new Response(null,{status:429}));
 const response=await handler(req());
 assert.equal(response.status,502);assert.match((await response.json()).error,/No simulated result/);
});

test("uses licensed ChartMine context when no authorized closing prices exist",async()=>{
 const captured=[];
 const handler=createHandler(x=>["SIGNAL_AUTHORIZED_CLOSES_JSON","SIGNAL_DATA_RIGHTS_CONFIRMED"].includes(x)?undefined:config[x],(url,request)=>{
   const p=JSON.parse(request.body);captured.push(p);
   const shape=p.response_format.json_schema.schema.properties;
   return shape.include ? result({include:[0,1,2]}) : result({stance:"neutral",citations:[shape.citations.items.enum[0]]});
 });
 const status=await handler(new Request(base+"/api/status"));
 assert.deepEqual(await status.json(),{enabled:false,nse:false,authorizedReady:true,authorizedMode:true,dataMode:"licensed-market-context",priceDataReady:false});
 const run=await handler(req());assert.equal(run.status,200);
 const out=await run.json();assert.equal(out.mode,"licensed-market-context");assert.equal(out.asOf,"2026-11-04");
 assert.equal(captured.length,4);
 assert.match(captured[1].messages[0].content,/cannot establish/);
 assert.match(captured[1].messages[1].content,/59\/100/);
 assert.match(out.evidence.find(x=>x.id==="M-03").locator,/CC BY 4.0/);
 assert.doesNotMatch(JSON.stringify(out),/1500|25000/);
});
