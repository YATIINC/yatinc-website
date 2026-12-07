#!/usr/bin/env node
"use strict";
/*
  Stop hook: after each reply, show this session's token totals and cost.
  Reads the session transcript that Claude Code writes (path arrives on stdin as JSON) and uses the
  "cost-state" records it keeps there, so the numbers are Claude Code's own, not guesses.
  Prints {"systemMessage": "..."} which Claude Code shows to you. Never blocks and never fails loudly.
  Nothing leaves your machine: it only reads the local transcript and a small file in the temp folder.
*/
const fs = require("fs");
const os = require("os");
const path = require("path");

function done(msg) {
  if (msg) process.stdout.write(JSON.stringify({ systemMessage: msg }));
  process.exit(0);
}
const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(Math.round(n)));
const usd = (n) => "$" + (n < 1 ? n.toFixed(3) : n.toFixed(2));

let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  try {
    const input = raw.trim() ? JSON.parse(raw) : {};
    const file = input.transcript_path;
    if (!file || !fs.existsSync(file)) return done();

    // Read from the end of the file in chunks until the newest cost-state record is found.
    const fd = fs.openSync(file, "r");
    const size = fs.fstatSync(fd).size;
    let state = null, pos = size, tail = "";
    const CHUNK = 1 << 20;
    while (pos > 0 && !state) {
      const len = Math.min(CHUNK, pos);
      pos -= len;
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, pos);
      tail = buf.toString("utf8") + tail;
      const lines = tail.split("\n");
      tail = pos > 0 ? lines.shift() : "";   // first line may be cut; keep it for the next chunk
      for (let i = lines.length - 1; i >= 0 && !state; i--) {
        if (!lines[i].includes('"cost-state"')) continue;
        try { const o = JSON.parse(lines[i]); if (o.type === "cost-state") state = o; } catch (e) { /* skip */ }
      }
    }
    fs.closeSync(fd);
    if (!state) return done();

    let input_t = 0, output_t = 0, cache_r = 0, cache_w = 0;
    const models = [];
    for (const [name, m] of Object.entries(state.modelUsage || {})) {
      input_t += m.inputTokens || 0; output_t += m.outputTokens || 0;
      cache_r += m.cacheReadInputTokens || 0; cache_w += m.cacheCreationInputTokens || 0;
      models.push(name.replace(/^claude-/, "") + " " + usd(m.costUSD || 0));
    }
    const total = state.totalCostUSD || 0;

    // Cost of this reply = change since the last time this hook ran in this session.
    const mark = path.join(os.tmpdir(), "claude-session-stats-" + String(input.session_id || "x").replace(/[^\w-]/g, "") + ".json");
    let prev = null;
    try { prev = JSON.parse(fs.readFileSync(mark, "utf8")); } catch (e) { /* first run */ }
    try { fs.writeFileSync(mark, JSON.stringify({ total, output_t })); } catch (e) { /* ignore */ }
    const delta = prev && total >= prev.total ? " | this reply " + usd(total - prev.total) : "";

    const unknown = state.hasUnknownModelCost ? " (some model prices unknown, so the cost is a floor)" : "";
    done(
      "Session so far: " + usd(total) + delta + unknown +
      "\nTokens: output " + fmt(output_t) + ", new input " + fmt(input_t) +
      ", cache read " + fmt(cache_r) + ", cache write " + fmt(cache_w) +
      "\nBy model: " + models.join(", ")
    );
  } catch (e) {
    done();   // a stats hook must never get in the way
  }
});
