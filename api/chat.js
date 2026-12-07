"use strict";
/*
  Yati, the YATI INC website assistant: serverless function (POST /api/chat).

  - Stateless: the chat window sends the conversation each time. Nothing is stored or logged
    (we never log what visitors write).
  - The Anthropic API key lives only in the ANTHROPIC_API_KEY environment variable on Vercel.
  - Limits are enforced here, not just in the chat window.
  - The assistant can't send email. It can only "propose" a lead; the visitor's own browser
    shows a card and sends it (through the website's contact form service) after they press Send.

  Settings (all optional, set in Vercel > Settings > Environment Variables):
    ANTHROPIC_API_KEY   required, secret
    CHAT_ENABLED        set to "false" to switch the assistant off without a deploy
    CHAT_MODEL          override the model (default below)
    CHAT_RATE_LIMIT     requests per visitor per hour, per server instance (default 30)
*/

const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");

const MODEL = process.env.CHAT_MODEL || "claude-sonnet-5-5";
const MAX_VISITOR_MESSAGES = 20;     // per conversation
const MAX_VISITOR_CHARS = 1000;      // per visitor message
const MAX_ASSISTANT_CHARS = 2500;    // per earlier assistant message sent back by the page
const MAX_REPLY_CHARS = 2000;        // what we return to the page
const MAX_TOKENS = 1200;             // thinking and answer together; answers are kept short by the instructions
const RATE_LIMIT = Number(process.env.CHAT_RATE_LIMIT) || 30;
const RATE_WINDOW_MS = 60 * 60 * 1000;

const CONTACT_FALLBACK =
  "Sorry, the assistant isn't available right now. You can reach the team at info@yatinc.us or +1 (650) 219-6114.";

/* ---------- knowledge (loaded once per server instance) ---------- */

function readLib(name) {
  return fs
    .readFileSync(path.join(__dirname, "_lib", name), "utf8")
    .replace(/<!--[\s\S]*?-->/g, "") // HTML comments hold pending, unapproved facts: never sent to the model
    .trim();
}

let SYSTEM_TEXT = null;
function systemText() {
  if (!SYSTEM_TEXT) SYSTEM_TEXT = readLib("instructions.md") + "\n\n" + readLib("knowledge.md");
  return SYSTEM_TEXT;
}

/* ---------- the one tool: propose a lead handoff (does not send anything) ---------- */

const LEAD_TOOL = {
  name: "propose_lead_handoff",
  description:
    "Show the visitor a card with their name, email, company and a one-line summary so they can press Send to pass it to the YATI INC team. " +
    "Call only after the visitor said yes to being contacted and gave their name and email. Nothing is sent until the visitor presses Send.",
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      name: { type: "string", description: "The visitor's name, exactly as they gave it." },
      email: { type: "string", description: "The visitor's email address, exactly as they gave it." },
      company: { type: "string", description: "Their company, or an empty string if they did not give one." },
      summary: { type: "string", description: "One or two plain sentences on what the visitor needs, written from their messages." },
    },
    required: ["name", "email", "company", "summary"],
    additionalProperties: false,
  },
};

function clean(value, max) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function validateLead(input) {
  if (!input || typeof input !== "object") return null;
  const lead = {
    name: clean(input.name, 100),
    email: clean(input.email, 254),
    company: clean(input.company, 120),
    summary: clean(input.summary, 500),
  };
  if (!lead.name || !lead.summary) return null;
  if (!/^[^\s@<>"',;:()\[\]\\]+@[^\s@<>"',;:()\[\]\\]+\.[^\s@<>"',;:()\[\]\\]{2,}$/.test(lead.email)) return null;
  return lead;
}

/* ---------- request checks ---------- */

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_VISITOR_MESSAGES * 2) {
    return { error: "bad_request" };
  }
  const out = [];
  let visitorCount = 0;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const expected = i % 2 === 0 ? "user" : "assistant";
    if (!m || typeof m !== "object" || m.role !== expected || typeof m.content !== "string") {
      return { error: "bad_request" };
    }
    const text = m.content.trim();
    if (!text) return { error: "bad_request" };
    if (expected === "user") {
      visitorCount++;
      if (text.length > MAX_VISITOR_CHARS) return { error: "too_long" };
    } else if (text.length > MAX_ASSISTANT_CHARS) {
      return { error: "bad_request" };
    }
    out.push({ role: expected, content: text });
  }
  if (out[out.length - 1].role !== "user") return { error: "bad_request" };
  if (visitorCount > MAX_VISITOR_MESSAGES) return { error: "conversation_limit" };
  return { messages: out };
}

function sameSite(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.host;
  } catch (e) {
    return false;
  }
}

/* Best-effort limit per server instance. The real protection is the spend limit set in the
   Anthropic Console, plus (recommended) a Vercel Firewall rate-limit rule on /api/chat. */
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [key, v] of hits) if (now - v.start > RATE_WINDOW_MS) hits.delete(key);
  }
  const entry = hits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count++;
  return entry.count > RATE_LIMIT;
}

function clientIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return fwd || String(req.headers["x-real-ip"] || "") || (req.socket && req.socket.remoteAddress) || "unknown";
}

/* ---------- calling Claude ---------- */

let client = null;
function getClient() {
  if (!client) client = new Anthropic({ timeout: 25000, maxRetries: 1 });
  return client;
}

function requestBody(messages) {
  return {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    // Low effort keeps replies quick and cheap for plain question-and-answer.
    output_config: { effort: "low" },
    // The instructions and fact sheet are identical for every visitor, so they are cached.
    system: [{ type: "text", text: systemText(), cache_control: { type: "ephemeral" } }],
    tools: [LEAD_TOOL],
    messages,
  };
}

async function askClaude(messages) {
  const c = getClient();
  const body = requestBody(messages);
  // If the safety system declines a request, the API retries it on a substitute model on its own.
  // If this option is ever rejected, fall back to a plain request so the chat keeps working.
  if (process.env.CHAT_FALLBACKS !== "off") {
    try {
      return await c.beta.messages.create({
        ...body,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } catch (err) {
      if (!(err instanceof Anthropic.BadRequestError)) throw err;
      console.error("chat: fallbacks option rejected, retrying without it:", err.status);
    }
  }
  return c.messages.create(body);
}

function readResponse(response) {
  if (response.stop_reason === "refusal") {
    return { reply: "Sorry, I can't help with that one. For anything else about YATI INC, ask away, or email info@yatinc.us." };
  }
  const blocks = Array.isArray(response.content) ? response.content : [];
  const text = blocks
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n\n")
    .trim();
  const toolUse = blocks.find((b) => b.type === "tool_use" && b.name === LEAD_TOOL.name);

  if (toolUse) {
    const lead = validateLead(toolUse.input);
    if (!lead) {
      return { reply: "I couldn't read those details properly. Could you check your name and email address for me?" };
    }
    return {
      reply: text || "I've put your details below. Please check them and press Send if they look right.",
      lead,
    };
  }
  if (!text) return { reply: "Sorry, I didn't catch that. Could you rephrase your question?" };
  return { reply: text.slice(0, MAX_REPLY_CHARS) };
}

/* ---------- handler ---------- */

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");

  // Health check: shows the function and its knowledge files deployed correctly. Reveals nothing secret.
  if (req.method === "GET") {
    try {
      systemText();
    } catch (e) {
      return send(res, 500, { status: "error", detail: "knowledge files missing" });
    }
    return send(res, 200, {
      status: "ok",
      enabled: process.env.CHAT_ENABLED !== "false",
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
    });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return send(res, 405, { error: "method_not_allowed" });
  }

  const local = !process.env.VERCEL_ENV; // allow tests and local runs without an Origin match
  if (!local && !sameSite(req)) return send(res, 403, { error: "forbidden" });

  if (process.env.CHAT_ENABLED === "false" || !process.env.ANTHROPIC_API_KEY) {
    return send(res, 503, { error: "unavailable", reply: CONTACT_FALLBACK });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = null;
    }
  }
  const checked = validateMessages(body && body.messages);
  if (checked.error) {
    const messages = {
      too_long: "That message is too long. Please keep it under 1,000 characters.",
      conversation_limit: "This conversation has reached its limit. Please start a new chat, or email info@yatinc.us.",
      bad_request: "Sorry, something went wrong with that message. Please try again.",
    };
    return send(res, 400, { error: checked.error, reply: messages[checked.error] });
  }

  if (rateLimited(clientIp(req))) {
    return send(res, 429, {
      error: "rate_limited",
      reply: "You've sent a lot of messages. Please try again later, or email info@yatinc.us.",
    });
  }

  try {
    const response = await askClaude(checked.messages);
    return send(res, 200, readResponse(response));
  } catch (err) {
    // Log the kind of failure only, never what the visitor wrote.
    console.error("chat: request failed:", err && err.status, err && err.name);
    const busy = err && (err.status === 429 || err.status === 529 || err.status === 503);
    return send(res, busy ? 503 : 502, {
      error: busy ? "busy" : "upstream_error",
      reply: busy ? "I'm a bit busy right now. Please try again in a moment, or email info@yatinc.us." : CONTACT_FALLBACK,
    });
  }
}

module.exports = handler;
module.exports._internals = { validateMessages, validateLead, readResponse, requestBody, systemText };
