"use strict";
/* Local preview: serves the site and runs api/chat.js against a fake Anthropic server (no key, no cost).
   Run: node test/dev-server.js   then open http://localhost:3000 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain" };

const fake = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    const last = body.messages[body.messages.length - 1].content;
    const msg = (content, stop) => ({ id: "msg_dev", type: "message", role: "assistant", model: body.model, content, stop_reason: stop || "end_turn", stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
    let out;
    if (/SLOW/.test(last)) { return setTimeout(() => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(msg([{ type: "text", text: "Sorry for the wait." }]))); }, 3000); }
    if (/ERR/.test(last)) { res.writeHead(500, { "content-type": "application/json" }); return res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "x" } })); }
    if (/book a call/i.test(last)) out = msg([{ type: "text", text: "You can pick a time here: https://calendly.com/yatinc-info/30min ." }]);
    else if (/lead|contact|talk/i.test(last)) out = msg([{ type: "text", text: "I've put your details below. Please check them and press Send if they look right." }, { type: "tool_use", id: "t1", name: "propose_lead_handoff", input: { name: "Sam Lee", email: "sam@example.com", company: "Acme Bakery", summary: "Interested in workflow automation for invoicing." } }], "tool_use");
    else if (/small business/i.test(last)) out = msg([{ type: "text", text: "Yes, YATI INC offers AI for small businesses:\n- Workflow automation\n- AI assistants and chatbots\n- Data insights and reporting\n- AI training for your team\n\nYou can read more here: https://yatinc.us/solutions/ai-for-small-business. What takes up most of your team's time?" }]);
    else out = msg([{ type: "text", text: "YATI INC is a consulting and professional services firm. You can email info@yatinc.us.\n\nWhich area are you most interested in?" }]);
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(out));
  });
});

fake.listen(0, () => {
  process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:" + fake.address().port;
  process.env.ANTHROPIC_API_KEY = "dev-key";
  process.env.CHAT_RATE_LIMIT = "1000";
  const handler = require("../api/chat.js");
  const port = Number(process.env.PORT) || 3000;
  http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/chat") {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => { try { req.body = raw ? JSON.parse(raw) : undefined; } catch (e) {} handler(req, res); });
      return;
    }
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith("/")) p += "index";
    let file = path.join(root, p);
    if (!path.extname(file) && fs.existsSync(file + ".html")) file += ".html";
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(port, () => console.log("Preview on http://localhost:" + port));
});
