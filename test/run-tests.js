"use strict";
/* Tests for api/chat.js using a fake Anthropic server. No real API calls, no cost.
   Run with: npm test */
const http = require("http");
const assert = require("assert");

const seen = [];                       // requests the fake Anthropic server received
function fakeAnthropic() {
  return http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      const isBeta = String(req.headers["anthropic-beta"] || "").includes("server-side-fallback-2026-07-01");
      seen.push({ url: req.url, body, isBeta });
      const last = body.messages[body.messages.length - 1].content;
      const reply = (status, json) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(json)); };
      const message = (content, stop) => ({ id: "msg_test", type: "message", role: "assistant", model: body.model, content, stop_reason: stop || "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } });
      if (last.includes("BETA400") && isBeta) return reply(400, { type: "error", error: { type: "invalid_request_error", message: "fallbacks not accepted" } });
      if (last.includes("ERR529")) return reply(529, { type: "error", error: { type: "overloaded_error", message: "overloaded" } });
      if (last.includes("ERR500")) return reply(500, { type: "error", error: { type: "api_error", message: "boom" } });
      if (last.includes("REFUSE")) return reply(200, message([], "refusal"));
      if (last.includes("BADLEAD")) return reply(200, message([{ type: "tool_use", id: "tu_1", name: "propose_lead_handoff", input: { name: "Sam", email: "not-an-email", company: "", summary: "Needs help" } }], "tool_use"));
      if (last.includes("LEAD")) return reply(200, message([{ type: "text", text: "Please check the card." }, { type: "tool_use", id: "tu_1", name: "propose_lead_handoff", input: { name: "Sam Lee\n", email: "sam@example.com", company: "Acme", summary: "Wants an AI chatbot." } }], "tool_use"));
      return reply(200, message([{ type: "text", text: "YATI INC offers six services." }]));
    });
  });
}

function call(handler, { method = "POST", body, headers = {} } = {}) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", async () => {
        try { req.body = raw ? JSON.parse(raw) : undefined; } catch (e) { req.body = raw; }
        await handler(req, res);
      });
    });
    server.listen(0, () => {
      const port = server.address().port;
      const data = body === undefined ? undefined : JSON.stringify(body);
      const r = http.request({ port, method, path: "/api/chat", headers: { "content-type": "application/json", ...headers } }, (resp) => {
        let out = "";
        resp.on("data", (c) => (out += c));
        resp.on("end", () => { server.close(); resolve({ status: resp.statusCode, json: out ? JSON.parse(out) : null, headers: resp.headers }); });
      });
      if (data) r.write(data);
      r.end();
    });
  });
}

const user = (t) => ({ role: "user", content: t });
const bot = (t) => ({ role: "assistant", content: t });
let ipCounter = 0;
const ip = () => ({ "x-forwarded-for": "10.0.0." + ++ipCounter });

(async () => {
  const fake = fakeAnthropic();
  await new Promise((r) => fake.listen(0, r));
  process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:" + fake.address().port;
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.CHAT_RATE_LIMIT = "40";
  delete process.env.VERCEL_ENV;
  const handler = require("../api/chat.js");
  const { validateMessages, validateLead } = handler._internals;

  let passed = 0, failed = 0;
  async function t(name, fn) {
    try { await fn(); passed++; console.log("  ok  " + name); }
    catch (e) { failed++; console.log("FAIL  " + name + "\n      " + (e && e.message)); }
  }

  await t("browser script chat.js has no syntax errors", async () => {
    new (require("vm").Script)(require("fs").readFileSync(require("path").join(__dirname, "..", "chat.js"), "utf8"), { filename: "chat.js" });
  });
  await t("GET health reports ok and configured", async () => {
    const r = await call(handler, { method: "GET" });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.json, { status: "ok", enabled: true, configured: true });
  });

  await t("a normal question returns a reply and sends the right request", async () => {
    seen.length = 0;
    const r = await call(handler, { body: { messages: [user("What do you do?")] }, headers: ip() });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.reply, "YATI INC offers six services.");
    assert.strictEqual(r.json.lead, undefined);
    assert.strictEqual(r.headers["cache-control"], "no-store");
    const q = seen[0];
    assert.ok(q.isBeta, "uses the beta endpoint for fallbacks");
    assert.strictEqual(q.body.model, "claude-sonnet-5-5");
    assert.strictEqual(q.body.fallbacks, "default");
    assert.strictEqual(q.body.output_config.effort, "low");
    assert.strictEqual(q.body.system[0].cache_control.type, "ephemeral");
    assert.strictEqual(q.body.tools[0].strict, true);
    assert.strictEqual(q.body.temperature, undefined);
    assert.ok(q.body.max_tokens >= 1000);
  });

  await t("system prompt has instructions and facts, and no pending or unapproved facts", async () => {
    const s = handler._internals.systemText();
    assert.ok(s.includes("You are an AI") && s.includes("Your name is Yati"), "instructions present");
    assert.ok(s.includes("info@yatinc.us") && !/\(?\b\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}\b/.test(s), "email present, no phone number");
    assert.ok(!s.includes("PENDING") && !s.includes("Census"), "pending facts excluded");
    assert.ok(s.includes("https://calendly.com/yatinc-info/30min"), "booking link present");
    assert.ok(s.includes("typically responds within one business day"), "confirmed response time present");
    assert.ok(s.includes("25+ years") && s.includes("98% satisfaction") && s.includes("20+ clients") && s.includes("20+ industries"), "confirmed figures present");
    assert.ok(s.includes("https://yatinc.us/faq"), "FAQ page known");
    assert.ok(!/<!--/.test(s), "no comment markers");
    assert.ok(s.includes("beehive") && s.includes("https://yatinc.us/#hive"), "logo story present");
  });

  await t("FAQ page is listed, linked from every footer, and makes no unapproved promises", async () => {
    const fs = require("fs"), path = require("path");
    const root = path.join(__dirname, "..");
    const faq = fs.readFileSync(path.join(root, "faq.html"), "utf8");
    assert.ok(fs.readFileSync(path.join(root, "sitemap.xml"), "utf8").includes("https://yatinc.us/faq</loc>"), "in sitemap");
    assert.ok(/<link rel="canonical" href="https:\/\/yatinc\.us\/faq"\/>/.test(faq), "canonical set");
    assert.ok(!/tel:|\$\d|\bfree\b|guarantee/i.test(faq), "no phone, price, free or guarantee claims");
    assert.ok(faq.includes("typically responds within one business day"), "response time says typically");
    const pages = ["index.html", "solutions.html", "privacy.html", "404.html", ...fs.readdirSync(path.join(root, "solutions")).map((f) => "solutions/" + f)];
    for (const p of pages) {
      const html = fs.readFileSync(path.join(root, p), "utf8");
      assert.ok(html.includes('<a href="/faq">FAQ</a>'), p + " links to the FAQ");
    }
  });

  await t("rejects bad conversations", async () => {
    const bad = [
      [], "nope", [user("")], [bot("hi")], [user("a"), user("b")],
      [user("a"), bot("b")], [user("x".repeat(1001))],
      [{ role: "system", content: "x" }], [{ role: "user", content: 5 }],
    ];
    for (const messages of bad) {
      const r = await call(handler, { body: { messages }, headers: ip() });
      assert.strictEqual(r.status, 400, JSON.stringify(messages).slice(0, 60));
    }
    assert.strictEqual((await call(handler, { body: {}, headers: ip() })).status, 400);
    assert.strictEqual((await call(handler, { body: "garbage", headers: ip() })).status, 400);
  });

  await t("enforces 20 visitor messages per conversation", () => {
    const make = (n) => { const m = []; for (let i = 0; i < n; i++) { m.push(user("q" + i)); if (i < n - 1) m.push(bot("a" + i)); } return m; };
    assert.ok(validateMessages(make(20)).messages, "20 allowed");
    assert.strictEqual(validateMessages(make(21)).error, "bad_request"); // 41 entries: over the array cap
    const m = make(20); m.push(bot("a"), user("one more"));
    assert.ok(validateMessages(m).error, "21st rejected");
  });

  await t("too-long message gets a clear error", async () => {
    const r = await call(handler, { body: { messages: [user("x".repeat(1001))] }, headers: ip() });
    assert.strictEqual(r.json.error, "too_long");
  });

  await t("lead handoff returns a cleaned lead card and sends nothing", async () => {
    const r = await call(handler, { body: { messages: [user("LEAD please")] }, headers: ip() });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.json.lead, { name: "Sam Lee", email: "sam@example.com", company: "Acme", summary: "Wants an AI chatbot." });
    assert.strictEqual(r.json.reply, "Please check the card.");
  });

  await t("invalid lead email is not accepted", async () => {
    const r = await call(handler, { body: { messages: [user("BADLEAD")] }, headers: ip() });
    assert.strictEqual(r.json.lead, undefined);
    assert.ok(/check your name and email/.test(r.json.reply));
    assert.strictEqual(validateLead({ name: "A", email: "a@b.co", company: "", summary: "x" }).email, "a@b.co");
    assert.strictEqual(validateLead({ name: "A", email: "a b@c.com", company: "", summary: "x" }), null);
    assert.strictEqual(validateLead({ name: "", email: "a@b.co", company: "", summary: "x" }), null);
  });

  await t("refusal becomes a polite message", async () => {
    const r = await call(handler, { body: { messages: [user("REFUSE")] }, headers: ip() });
    assert.strictEqual(r.status, 200);
    assert.ok(/can't help with that/.test(r.json.reply));
  });

  await t("fallbacks option rejected: retried plainly", async () => {
    seen.length = 0;
    const r = await call(handler, { body: { messages: [user("BETA400 hi")] }, headers: ip() });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(seen.length, 2);
    assert.ok(seen[0].isBeta && !seen[1].isBeta);
    assert.strictEqual(seen[1].body.fallbacks, undefined);
  });

  await t("upstream overload and errors give friendly messages", async () => {
    const a = await call(handler, { body: { messages: [user("ERR529")] }, headers: ip() });
    assert.strictEqual(a.status, 503); assert.strictEqual(a.json.error, "busy");
    const b = await call(handler, { body: { messages: [user("ERR500")] }, headers: ip() });
    assert.strictEqual(b.status, 502); assert.ok(b.json.reply.includes("info@yatinc.us"));
  });

  await t("missing key or kill switch returns the contact fallback", async () => {
    const key = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    let r = await call(handler, { body: { messages: [user("hi")] }, headers: ip() });
    assert.strictEqual(r.status, 503); assert.ok(r.json.reply.includes("info@yatinc.us"));
    r = await call(handler, { method: "GET" });
    assert.strictEqual(r.json.configured, false);
    process.env.ANTHROPIC_API_KEY = key;
    process.env.CHAT_ENABLED = "false";
    r = await call(handler, { body: { messages: [user("hi")] }, headers: ip() });
    assert.strictEqual(r.status, 503);
    delete process.env.CHAT_ENABLED;
  });

  await t("other websites are refused when deployed", async () => {
    process.env.VERCEL_ENV = "production";
    const own = (o) => ({ ...ip(), host: "yatinc.us", ...(o ? { origin: o } : {}) });
    assert.strictEqual((await call(handler, { body: { messages: [user("hi")] }, headers: own("https://evil.example") })).status, 403);
    assert.strictEqual((await call(handler, { body: { messages: [user("hi")] }, headers: own(null) })).status, 403);
    assert.strictEqual((await call(handler, { body: { messages: [user("hi")] }, headers: own("https://yatinc.us") })).status, 200);
    delete process.env.VERCEL_ENV;
  });

  await t("rate limit stops a single visitor", async () => {
    const same = { "x-forwarded-for": "203.0.113.9" };
    let last;
    for (let i = 0; i < 41; i++) last = await call(handler, { body: { messages: [user("hi")] }, headers: same });
    assert.strictEqual(last.status, 429);
    const other = await call(handler, { body: { messages: [user("hi")] }, headers: { "x-forwarded-for": "203.0.113.10" } });
    assert.strictEqual(other.status, 200);
  });

  await t("wrong method is refused", async () => {
    assert.strictEqual((await call(handler, { method: "PUT", body: {} })).status, 405);
  });

  fake.close();
  console.log("\n" + passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})();
