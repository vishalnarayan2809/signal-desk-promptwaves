"use strict";
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { createHandler } = require("./live-agent.cjs");
const { Readable } = require("node:stream");
const fn = createHandler(name => process.env[name]);
const port = 8765, base = "http://127.0.0.1:" + port;
const staticFiles = new Map([["/","index.html"],...["/style.css","/engine.js","/ui.js","/evaluation.js","/evaluation-ui.js"].map(x=>[x,x.slice(1)])]);
createServer(async (req,res)=>{
  try {
    if (req.headers.host !== "127.0.0.1:" + port && req.headers.host !== "localhost:" + port) {res.writeHead(403).end(); return;}
    const url=new URL(req.url, "http://"+req.headers.host);
    if (url.pathname.startsWith("/api/")) {
      const body=req.method === "GET" || req.method === "HEAD" ? undefined:Readable.toWeb(req);
      const r=await fn(new Request(url,{method:req.method,headers:req.headers,body,duplex:"half"}));
      res.writeHead(r.status,Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    const file=staticFiles.get(url.pathname);
    if (!file || req.method !== "GET") {res.writeHead(404).end();return;}
    const type=file.endsWith(".html")?"text/html":file.endsWith(".css")?"text/css":"text/javascript";
    res.writeHead(200,{"Content-Type":type+"; charset=utf-8","X-Content-Type-Options":"nosniff"});
    res.end(await readFile(require("node:path").join(__dirname,file)));
  } catch { if(!res.headersSent)res.writeHead(500); res.end(); }
}).listen(port,"127.0.0.1",()=>console.log("Signal Desk: "+base));
