import live from "../../live-agent.cjs";
const handler = live.createHandler((name) => Netlify.env.get(name));
export default handler;
export const config = {
  path: ["/api/status","/api/authorized-review"],
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: "domain", action: "rate_limit" },
};
