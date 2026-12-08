/* Yati, the YATI INC website assistant: the chat window.
   One <script src="/chat.js" defer> per page. Talks to /api/chat. No libraries.
   - The conversation lives in this browser tab only (sessionStorage) and is sent to /api/chat
     with each message. We do not store it on a server.
   - The assistant can only propose a lead. Nothing is emailed until the visitor presses Send,
     and the email goes out from the visitor's own browser through the same service as the contact form. */
(function(){
  "use strict";
  if (window.__yatiChat) return;
  window.__yatiChat = true;

  var NAME = "Yati";
  var API = "/api/chat";
  var MAX_CHARS = 1000;
  var MAX_VISITOR_MESSAGES = 20;
  var STORE_KEY = "yati-chat-v1";
  var ACCESS_KEY = "48c22973-edb1-436c-96bb-6d875700bf59";  // Web3Forms access key, public by design (same as the contact form)
  var INTRO = "Hi, I'm Yati, an AI assistant for YATI INC. I can answer questions about our services and help you get in touch with the team. What would you like to know?";
  var NOTE_SENT = "[The visitor sent this summary to the team using the Send button.]";
  var NOTE_CANCELLED = "[The visitor chose not to send this summary.]";

  var history = [];   // what is sent to the server: [{role, content}]
  var items = [];     // what is shown: [{kind:"me"|"bot"|"lead", text, lead, state}]
  var busy = false;
  var open = false;

  /* ---------- tiny helpers ---------- */
  function el(tag, cls, text){
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function save(){
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify({h: history, i: items, o: open})); } catch (e) {}
  }
  function load(){
    try {
      var s = JSON.parse(sessionStorage.getItem(STORE_KEY) || "null");
      if (s && Array.isArray(s.h) && Array.isArray(s.i)) { history = s.h; items = s.i; open = !!s.o; }
    } catch (e) {}
  }
  function visitorCount(){
    return history.filter(function(m){ return m.role === "user"; }).length;
  }

  /* ---------- turn plain text into safe DOM (no HTML from the server is ever trusted) ---------- */
  var LINKS = /(https:\/\/(?:www\.)?yatinc\.us[^\s]*|https:\/\/calendly\.com\/yatinc-info\/30min|info@yatinc\.us)/g;
  function linkify(parent, text){
    text.split(LINKS).forEach(function(part, i){
      if (i % 2 === 0) { if (part) parent.appendChild(document.createTextNode(part)); return; }
      var trail = "";
      var m = part.match(/[.,;:!?)]+$/);
      if (m && part.indexOf("http") === 0) { trail = m[0]; part = part.slice(0, -trail.length); }
      var a = document.createElement("a");
      a.textContent = part;
      if (part.indexOf("http") === 0) a.href = part;
      else a.href = "mailto:" + part;
      parent.appendChild(a);
      if (trail) parent.appendChild(document.createTextNode(trail));
    });
  }
  function renderText(container, text){
    var BULLET = /^\s*[-*\u2022]\s+/;
    text.split(/\n{2,}/).forEach(function(block){
      var lines = block.split("\n").filter(function(l){ return l.trim() !== ""; });
      var para = null, list = null;
      lines.forEach(function(l){
        if (BULLET.test(l)) {
          para = null;
          if (!list) { list = el("ul"); container.appendChild(list); }
          var li = el("li"); linkify(li, l.replace(BULLET, "")); list.appendChild(li);
        } else {
          list = null;
          if (!para) { para = el("p"); container.appendChild(para); }
          else para.appendChild(document.createElement("br"));
          linkify(para, l);
        }
      });
    });
  }

  /* ---------- build the window ---------- */
  var launcher = el("button", "yc-launcher");
  launcher.type = "button";
  launcher.setAttribute("aria-haspopup", "dialog");
  launcher.setAttribute("aria-label", "Chat with Yati (AI)");
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "yc-panel");
  // The YATI logo in a white circle, with a small chat-bubble badge so it still reads as "chat" on its own.
  launcher.innerHTML = '<span class="yc-logo"><img src="/logo-nav.png" width="26" height="25" alt="" onerror="this.remove()"/></span>' +
    '<svg class="yc-bubble" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  var launcherText = el("span", "", "Chat with Yati (AI)");
  launcher.appendChild(launcherText);

  var panel = el("div", "yc-panel");
  panel.id = "yc-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "yc-title");

  var head = el("div", "yc-head");
  var avatar = el("span", "yc-avatar");
  avatar.innerHTML = '<img src="/logo-nav.png" width="26" height="25" alt="" onerror="this.remove()"/>';
  var title = el("h2", "yc-title", NAME);
  title.id = "yc-title";
  title.appendChild(el("span", "yc-badge", "AI"));
  var newBtn = el("button", "", "New chat");
  newBtn.type = "button";
  var closeBtn = el("button", "");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Close chat");
  closeBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  head.appendChild(avatar); head.appendChild(title); head.appendChild(newBtn); head.appendChild(closeBtn);

  var log = el("div", "yc-log");
  log.setAttribute("role", "log");
  log.setAttribute("aria-live", "polite");
  log.setAttribute("aria-label", "Conversation");

  var foot = el("div", "yc-foot");
  var form = el("form", "yc-form");
  var input = el("textarea");
  input.rows = 1;
  input.maxLength = MAX_CHARS;
  input.placeholder = "Type your question";
  input.setAttribute("aria-label", "Your message");
  input.autocomplete = "off";
  var sendBtn = el("button", "yc-send", "Send");
  sendBtn.type = "submit";
  form.appendChild(input); form.appendChild(sendBtn);
  var fine = el("p", "yc-fine");
  fine.appendChild(document.createTextNode("AI assistant, so answers can be wrong. Your messages are processed by Anthropic's Claude to write replies. Please don't share sensitive information. "));
  var pl = el("a", "", "Privacy Policy"); pl.href = "/privacy";
  fine.appendChild(pl);
  foot.appendChild(form); foot.appendChild(fine);

  panel.appendChild(head); panel.appendChild(log); panel.appendChild(foot);

  /* ---------- rendering ---------- */
  function scrollTo(node, top){
    if (top) log.scrollTop = Math.max(0, node.offsetTop - 8);
    else log.scrollTop = log.scrollHeight;
  }

  function leadRows(lead){
    var dl = el("dl");
    [["Name", lead.name], ["Email", lead.email], ["Company", lead.company || "Not given"], ["Needs", lead.summary]].forEach(function(r){
      dl.appendChild(el("dt", "", r[0]));
      dl.appendChild(el("dd", "", r[1]));
    });
    return dl;
  }

  function renderLead(item){
    var card = el("div", "yc-card");
    var lead = item.lead;
    card.appendChild(el("h3", "", item.state === "sent" ? "Sent to the YATI INC team" : "Send this to the YATI INC team?"));
    card.appendChild(leadRows(lead));
    var status = el("p", "yc-status");
    status.setAttribute("role", "status");
    if (item.state === "sent") {
      status.textContent = "Thank you. The team will follow up by email.";
      card.appendChild(status);
    } else if (item.state === "cancelled") {
      card.firstChild.textContent = "Not sent";
      status.textContent = "Nothing was sent. You can also email info@yatinc.us.";
      card.appendChild(status);
    } else {
      card.appendChild(el("p", "", "This goes to info@yatinc.us and includes only what is shown here. Nothing is sent until you press Send."));
      var actions = el("div", "yc-actions");
      var go = el("button", "yc-btn yc-btn-primary", "Send");
      go.type = "button";
      var no = el("button", "yc-btn yc-btn-quiet", "Don't send");
      no.type = "button";
      actions.appendChild(go); actions.appendChild(no);
      card.appendChild(actions);
      card.appendChild(status);
      go.addEventListener("click", function(){ sendLead(item, go, no, status); });
      no.addEventListener("click", function(){ finishLead(item, "cancelled"); });
    }
    return card;
  }

  // A reply or the typing dots, with the little bee beside it. The bee is decoration (alt="").
  function botRow(inner){
    var row = el("div", "yc-botrow");
    var bee = el("span", "yc-bee");
    bee.innerHTML = '<img src="/bee.svg" width="22" height="22" alt="" onerror="this.remove()"/>';
    row.appendChild(bee);
    row.appendChild(inner);
    return row;
  }

  function renderItem(item){
    var node;
    if (item.kind === "me") { node = el("div", "yc-msg yc-me", item.text); }
    else if (item.kind === "bot") { node = el("div", "yc-msg yc-bot"); renderText(node, item.text); node = botRow(node); }
    else if (item.kind === "note") { node = el("div", "yc-note"); renderText(node, item.text); }
    else { node = renderLead(item); }
    return node;
  }

  function renderAll(){
    log.textContent = "";
    var intro = el("div", "yc-msg yc-bot"); renderText(intro, INTRO);
    log.appendChild(botRow(intro));
    items.forEach(function(it){ log.appendChild(renderItem(it)); });
    scrollTo(log, false);
    updateInput();
  }

  function addItem(item, topOfNew){
    items.push(item);
    var node = renderItem(item);
    log.appendChild(node);
    scrollTo(node, topOfNew);
    save();
  }

  var typing = null;
  function showTyping(){
    var dots = el("div", "yc-typing");
    dots.setAttribute("role", "status");
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));
    dots.appendChild(document.createElement("span"));
    dots.appendChild(el("small", "yc-sr", "Yati is writing a reply"));
    typing = botRow(dots);
    log.appendChild(typing);
    scrollTo(typing, false);
  }
  function hideTyping(){ if (typing && typing.parentNode) typing.parentNode.removeChild(typing); typing = null; }

  function updateInput(){
    var atLimit = visitorCount() >= MAX_VISITOR_MESSAGES;
    input.disabled = busy || atLimit;
    sendBtn.disabled = busy || atLimit;
    if (atLimit) {
      input.placeholder = "Chat limit reached";
      if (!log.querySelector(".yc-limit")) {
        var n = el("div", "yc-note yc-limit");
        n.appendChild(document.createTextNode("This chat has reached its message limit. Start a new chat, or email info@yatinc.us."));
        log.appendChild(n);
      }
    } else {
      input.placeholder = "Type your question";
    }
  }

  function autosize(){
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 120) + "px";
  }

  /* ---------- talking to the server ---------- */
  function ask(text){
    busy = true;
    history.push({role: "user", content: text});
    addItem({kind: "me", text: text}, false);
    updateInput();
    showTyping();

    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function(){ if (ctl) ctl.abort(); }, 45000);

    function fail(message){
      // The visitor's message was not answered, so take it back out and let them retry.
      history.pop();
      items.pop();
      var mine = log.querySelectorAll(".yc-me");
      if (mine.length) mine[mine.length - 1].parentNode.removeChild(mine[mine.length - 1]);
      input.value = text; autosize();
      addItem({kind: "note", text: message}, false);
    }

    fetch(API, {
      method: "POST",
      headers: {"Content-Type": "application/json", "Accept": "application/json"},
      body: JSON.stringify({messages: history}),
      signal: ctl ? ctl.signal : undefined
    }).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){ return {ok: r.ok, status: r.status, j: j}; });
    }).then(function(res){
      hideTyping();
      if (res.ok && res.j && typeof res.j.reply === "string") {
        history.push({role: "assistant", content: res.j.reply});
        addItem({kind: "bot", text: res.j.reply}, true);
        if (res.j.lead) addItem({kind: "lead", lead: res.j.lead, state: "pending"}, false);
      } else {
        fail((res.j && res.j.reply) || "Sorry, that didn't work. Please try again, or email info@yatinc.us.");
      }
    }).catch(function(){
      hideTyping();
      fail("Sorry, I couldn't reach the assistant. Please check your connection and try again, or email info@yatinc.us.");
    }).then(function(){
      clearTimeout(timer);
      busy = false;
      updateInput();
      save();
      if (open && !input.disabled) input.focus();
    });
  }

  /* ---------- the lead card ---------- */
  function annotate(note){
    // Tell the assistant, in the history it will see next, what happened to the card.
    for (var i = history.length - 1; i >= 0; i--) {
      if (history[i].role === "assistant") { history[i].content += "\n\n" + note; break; }
    }
  }
  function finishLead(item, state){
    item.state = state;
    annotate(state === "sent" ? NOTE_SENT : NOTE_CANCELLED);
    renderAll();
    save();
  }
  function sendLead(item, go, no, status){
    var lead = item.lead;
    go.disabled = true; no.disabled = true;
    status.className = "yc-status"; status.textContent = "Sending…";
    fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {"Content-Type": "application/json", "Accept": "application/json"},
      body: JSON.stringify({
        access_key: ACCESS_KEY,
        subject: "New enquiry from the website AI assistant",
        from_name: "Yati, the YATI INC website assistant",
        name: lead.name,
        email: lead.email,
        replyto: lead.email,
        company: lead.company || "",
        message: lead.summary + "\n\n(The visitor reviewed this summary and pressed Send in the website chat. Only these details were sent.)"
      })
    }).then(function(r){ return r.json().then(function(j){ return r.ok && j.success; }); })
      .then(function(ok){
        if (ok) { finishLead(item, "sent"); }
        else { throw new Error("not sent"); }
      })
      .catch(function(){
        go.disabled = false; no.disabled = false;
        status.className = "yc-status err";
        status.textContent = "Sorry, that didn't send. Please try again or email info@yatinc.us.";
      });
  }

  /* ---------- open, close, reset ---------- */
  function openPanel(){
    open = true;
    panel.hidden = false;
    launcher.hidden = true;
    launcher.setAttribute("aria-expanded", "true");
    renderAll();
    save();
    if (!input.disabled) input.focus();
  }
  function closePanel(){
    open = false;
    panel.hidden = true;
    launcher.hidden = false;
    launcher.setAttribute("aria-expanded", "false");
    save();
    launcher.focus();
  }
  function reset(){
    if (busy) return;
    history = []; items = []; input.value = ""; autosize();
    try { sessionStorage.removeItem(STORE_KEY); } catch (e) {}
    renderAll();
    save();
    input.focus();
  }

  launcher.addEventListener("click", openPanel);
  /* Any element marked data-open-chat (for example the "Ask Yati" button by the contact form) opens the window.
     Those elements start hidden and are shown here, so visitors without JavaScript never see a dead button. */
  var openers = document.querySelectorAll("[data-open-chat]");
  for (var oi = 0; oi < openers.length; oi++) { openers[oi].hidden = false; openers[oi].addEventListener("click", openPanel); }
  closeBtn.addEventListener("click", closePanel);
  newBtn.addEventListener("click", reset);
  document.addEventListener("keydown", function(e){ if (open && e.key === "Escape") closePanel(); });

  form.addEventListener("submit", function(e){
    e.preventDefault();
    var text = input.value.trim();
    if (!text || busy || visitorCount() >= MAX_VISITOR_MESSAGES) return;
    if (text.length > MAX_CHARS) { text = text.slice(0, MAX_CHARS); }
    input.value = ""; autosize();
    ask(text);
  });
  input.addEventListener("keydown", function(e){
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : sendBtn.click(); }
  });
  input.addEventListener("input", autosize);

  /* ---------- start ---------- */
  function start(){
    var css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "/chat.css";
    document.head.appendChild(css);
    load();
    document.body.appendChild(launcher);
    document.body.appendChild(panel);
    if (open) { panel.hidden = false; launcher.hidden = true; launcher.setAttribute("aria-expanded", "true"); renderAll(); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
