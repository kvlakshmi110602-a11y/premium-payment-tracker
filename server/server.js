// Zero-dependency Node.js REST API for the Premium Payment Tracker sample.
const http = require("http");
const fs = require("fs");
const path = require("path");
const payments = require("../lib/payments");

const store = payments.createStore();
const PORT = process.env.PORT || 3017;

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new Error("bad-json")); }
    });
  });
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(fs.readFileSync(path.join(__dirname, "../public/index.html")));
    }
    if (req.method === "GET" && url.pathname === "/api/health") return send(res, 200, { ok: true });
    if (req.method === "GET" && url.pathname === "/api/summary") return send(res, 200, payments.summary(store));
    if (req.method === "GET" && url.pathname === "/api/policies") {
      return send(res, 200, { policies: payments.listPolicies(store, Object.fromEntries(url.searchParams)) });
    }
    if (req.method === "GET" && url.pathname === "/api/payments") {
      return send(res, 200, { payments: payments.paymentHistory(store, url.searchParams.get("policyId") || undefined) });
    }
    if (req.method === "GET" && url.pathname === "/api/upcoming") {
      return send(res, 200, { upcoming: payments.upcoming(store, Number(url.searchParams.get("days")) || 45) });
    }
    if (req.method === "POST" && url.pathname === "/api/payments") {
      const r = payments.recordPayment(store, await readBody(req));
      return send(res, r.ok ? 201 : r.status, r);
    }
    if (req.method === "POST" && url.pathname === "/api/payments/schedule") {
      const r = payments.schedulePayment(store, await readBody(req));
      return send(res, r.ok ? 201 : r.status, r);
    }
    const cancel = url.pathname.match(/^\/api\/payments\/([\w-]+)\/cancel$/);
    if (req.method === "POST" && cancel) {
      const r = payments.cancelScheduled(store, cancel[1]);
      return send(res, r.ok ? 200 : r.status, r);
    }
    const retry = url.pathname.match(/^\/api\/payments\/([\w-]+)\/retry$/);
    if (req.method === "POST" && retry) {
      const r = payments.retryFailed(store, retry[1]);
      return send(res, r.ok ? 201 : r.status, r);
    }
    const autopay = url.pathname.match(/^\/api\/policies\/([\w-]+)\/autopay$/);
    if (req.method === "POST" && autopay) {
      const b = await readBody(req);
      const r = payments.setAutopay(store, autopay[1], b.enabled);
      return send(res, r.ok ? 200 : r.status, r);
    }
    return send(res, 404, { error: "Not found." });
  } catch (e) {
    if (e.message === "bad-json") return send(res, 400, { error: "Request body must be valid JSON." });
    return send(res, 500, { error: "Unexpected server error." });
  }
});
if (require.main === module) server.listen(PORT, () => console.log(`Premium Payment Tracker demo at http://localhost:${PORT}`));
module.exports = server;
