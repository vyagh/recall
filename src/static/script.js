const output = document.getElementById("output");
const input  = document.getElementById("input");
const progressBar = document.getElementById("progress-bar");

// --- Font-size controls ---

const FONT_MIN = 10, FONT_MAX = 20, FONT_STEP = 1, FONT_DEFAULT = 13;

function getFontSize() {
  return parseInt(localStorage.getItem("recall-fontsize") || FONT_DEFAULT, 10);
}

function setFontSize(px) {
  px = Math.max(FONT_MIN, Math.min(FONT_MAX, px));
  document.documentElement.style.fontSize = px + "px";
  localStorage.setItem("recall-fontsize", px);
  document.getElementById("font-label").textContent = px + "px";
}

document.getElementById("font-down").addEventListener("click", (e) => {
  e.stopPropagation();
  setFontSize(getFontSize() - FONT_STEP);
});

document.getElementById("font-up").addEventListener("click", (e) => {
  e.stopPropagation();
  setFontSize(getFontSize() + FONT_STEP);
});

setFontSize(getFontSize());

// --- Theme toggle ---

const themeBtn = document.getElementById("theme-toggle");

function getTheme() {
  return localStorage.getItem("recall-theme") || "dark";
}

function setTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem("recall-theme", t);
  themeBtn.textContent = t === "light" ? "\u2600" : "\u263E"; // ☀ or ☾
}

themeBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  setTheme(getTheme() === "dark" ? "light" : "dark");
});

setTheme(getTheme());

// --- Query history ---

const HISTORY_MAX = 50;

function getHistory() {
  try { return JSON.parse(localStorage.getItem("recall-history") || "[]"); }
  catch { return []; }
}

function pushHistory(q) {
  const h = getHistory();
  // Don't duplicate the last entry
  if (h.length > 0 && h[h.length - 1] === q) return;
  h.push(q);
  if (h.length > HISTORY_MAX) h.shift();
  localStorage.setItem("recall-history", JSON.stringify(h));
}

let historyIndex = -1;
let historyDraft = ""; // what the user was typing before navigating history

// --- Helpers ---

function ts() {
  const d = new Date();
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

function scrollDown() {
  requestAnimationFrame(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })
  );
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

function unique(arr) { return [...new Set(arr)]; }

// --- Progress bar ---

function startProgress() {
  progressBar.classList.remove("done", "fade-out");
  progressBar.style.transform = "";
  // Force reflow so the animation restarts
  void progressBar.offsetWidth;
  progressBar.classList.add("loading");
}

function stopProgress() {
  progressBar.classList.remove("loading");
  progressBar.classList.add("done");
  setTimeout(() => {
    progressBar.classList.add("fade-out");
    setTimeout(() => {
      progressBar.classList.remove("done", "fade-out");
      progressBar.style.transform = "scaleX(0)";
      progressBar.style.opacity = "0";
    }, 400);
  }, 300);
}

// --- Markdown renderer ---

function renderMarkdown(text) {
  let s = text.replace(/\r\n/g, "\n");

  s = s.replace(/```(\w*)\n([\s\S]*?)```/g, (_, _lang, code) =>
    `<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`
  );

  const lines = s.split("\n");
  let html = "", inUl = false, inOl = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.includes("<pre>")) {
      let block = line;
      while (!block.includes("</pre>") && i + 1 < lines.length) { i++; block += "\n" + lines[i]; }
      if (inUl) { html += "</ul>"; inUl = false; }
      if (inOl) { html += "</ol>"; inOl = false; }
      html += block;
      continue;
    }

    const bullet = line.match(/^[\s]*[-*]\s+(.*)/);
    if (bullet) {
      if (inOl) { html += "</ol>"; inOl = false; }
      if (!inUl) { html += "<ul>"; inUl = true; }
      html += `<li>${inlineFmt(bullet[1])}</li>`;
      continue;
    }

    const num = line.match(/^[\s]*\d+[.)]\s+(.*)/);
    if (num) {
      if (inUl) { html += "</ul>"; inUl = false; }
      if (!inOl) { html += "<ol>"; inOl = true; }
      html += `<li>${inlineFmt(num[1])}</li>`;
      continue;
    }

    if (inUl) { html += "</ul>"; inUl = false; }
    if (inOl) { html += "</ol>"; inOl = false; }
    if (line.trim() === "") continue;
    html += `<p>${inlineFmt(line)}</p>`;
  }

  if (inUl) html += "</ul>";
  if (inOl) html += "</ol>";
  return html;
}

function inlineFmt(t) {
  t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/__(.+?)__/g, "<strong>$1</strong>");
  t = t.replace(/\*(.+?)\*/g, "<em>$1</em>");
  t = t.replace(/_(.+?)_/g, "<em>$1</em>");
  return t;
}

// --- Rendering ---

function addHeader(chunks, notesPath) {
  const div = document.createElement("div");
  div.className = "header";
  div.innerHTML =
    `<div class="brand">recall</div>` +
    `<div class="ready"><span>${chunks}</span> chunks from <span>${escapeHtml(notesPath || "~/Documents")}</span></div>`;
  output.appendChild(div);
}

function addEntry(query, answerHtml, elapsed, sources, isSystem, isError) {
  const entry = document.createElement("div");
  entry.className = "entry entry-new"; // start invisible for animation

  const qLine =
    `<div class="query-line">` +
    `<span class="ts">${ts()}</span>` +
    `<span class="q-prompt">&gt;</span>` +
    `<span class="q-text">${escapeHtml(query)}</span>` +
    `</div>`;

  const ansClass = isError ? "answer error-text" : isSystem ? "answer system" : "answer";
  const metaHtml = elapsed != null ? `<div class="meta">${elapsed}s</div>` : "";

  // Sources column
  let sourcesHtml = "";
  const hasSources = sources && sources.length > 0;
  if (hasSources) {
    const dedupe = unique(sources);
    sourcesHtml = `<div class="sources-col">`;
    sourcesHtml += `<div class="sources-heading">sources</div>`;
    dedupe.forEach((s) => {
      const clean = s.replace(/^~\//, "");
      const lastSlash = clean.lastIndexOf("/");
      const dir = lastSlash >= 0 ? clean.substring(0, lastSlash + 1) : "";
      const file = lastSlash >= 0 ? clean.substring(lastSlash + 1) : clean;
      sourcesHtml +=
        `<div class="src-item" data-path="${escapeHtml(s)}">` +
        `<span class="src-dir">${escapeHtml(dir)}</span>` +
        `<span class="src-file">${escapeHtml(file)}</span>` +
        `</div>`;
    });
    sourcesHtml += `</div>`;
  }

  entry.innerHTML =
    qLine +
    `<div class="entry-body${hasSources ? " has-sources" : ""}">` +
    `<div class="answer-col">` +
    `<div class="${ansClass}">${answerHtml}</div>` +
    metaHtml +
    `</div>` +
    sourcesHtml +
    `</div>`;

  output.appendChild(entry);

  // Trigger fade-in animation
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      entry.classList.remove("entry-new");
      entry.classList.add("entry-enter");
      setTimeout(() => entry.classList.remove("entry-enter"), 350);
    });
  });

  scrollDown();
}

function showThinking() {
  startProgress();
  const div = document.createElement("div");
  div.className = "thinking-block";
  div.id = "thinking";
  div.innerHTML = `thinking<span class="dot-anim"><span>.</span><span>.</span><span>.</span></span>`;
  output.appendChild(div);
  scrollDown();
}

function hideThinking() {
  stopProgress();
  const el = document.getElementById("thinking");
  if (el) el.remove();
}

// --- Source preview ---

const previewOverlay = document.getElementById("preview-overlay");
const previewTitle   = document.getElementById("preview-title");
const previewContent = document.getElementById("preview-content");
const previewTrunc   = document.getElementById("preview-truncated");

function openPreview(path) {
  previewTitle.textContent = path;
  previewContent.textContent = "loading...";
  previewTrunc.classList.add("hidden");
  previewOverlay.classList.remove("hidden");

  fetch("/api/preview?path=" + encodeURIComponent(path))
    .then((r) => r.json())
    .then((data) => {
      if (data.error) {
        previewContent.textContent = "error: " + data.error;
      } else {
        previewContent.textContent = data.content;
        if (data.truncated) previewTrunc.classList.remove("hidden");
      }
    })
    .catch((e) => {
      previewContent.textContent = "error: " + e.message;
    });
}

function closePreview() {
  previewOverlay.classList.add("hidden");
}

document.getElementById("preview-close").addEventListener("click", closePreview);

previewOverlay.addEventListener("click", (e) => {
  if (e.target === previewOverlay) closePreview();
});

// Delegate clicks on source items
document.addEventListener("click", (e) => {
  const srcItem = e.target.closest(".src-item");
  if (srcItem && srcItem.dataset.path) {
    e.stopPropagation();
    openPreview(srcItem.dataset.path);
  }
});

// --- Commands ---

const COMMANDS = ["/help", "/config", "/sources", "/clear"];

const HELP_HTML =
  `<strong>commands</strong>` +
  `<p>  <span style="color:var(--accent)">/help</span>     show this help</p>` +
  `<p>  <span style="color:var(--accent)">/config</span>   show configuration</p>` +
  `<p>  <span style="color:var(--accent)">/sources</span>  list indexed files</p>` +
  `<p>  <span style="color:var(--accent)">/clear</span>    clear terminal</p>` +
  `<p></p>` +
  `<strong>shortcuts</strong>` +
  `<p>  <span style="color:var(--dim)">Ctrl +/-</span>  text size</p>` +
  `<p>  <span style="color:var(--dim)">Ctrl L</span>    clear terminal</p>` +
  `<p>  <span style="color:var(--dim)">Esc</span>       clear input</p>` +
  `<p>  <span style="color:var(--dim)">Up/Down</span>   query history</p>` +
  `<p>  <span style="color:var(--dim)">Tab</span>       autocomplete commands</p>`;

async function handleCommand(cmd) {
  if (cmd === "/help") {
    addEntry(cmd, HELP_HTML, null, null, true, false);
    return true;
  }

  if (cmd === "/clear") {
    output.innerHTML = "";
    init();
    return true;
  }

  if (cmd === "/config") {
    showThinking();
    try {
      const res = await fetch("/api/config");
      const data = await res.json();
      hideThinking();
      const html =
        `<strong>configuration</strong>` +
        `<p>  llm         <span style="color:var(--fg-bright)">${escapeHtml(data.llm)}</span> <span style="color:var(--dim)">(local via Ollama)</span></p>` +
        `<p>  embedding   <span style="color:var(--fg-bright)">${escapeHtml(data.embedding)}</span></p>` +
        `<p>  chunk_size  <span style="color:var(--fg-bright)">${data.chunk_size}</span></p>` +
        `<p>  top_k       <span style="color:var(--fg-bright)">${data.top_k}</span></p>` +
        `<p>  notes_path  <span style="color:var(--fg-bright)">${escapeHtml(data.notes_path)}</span></p>` +
        `<p>  chunks      <span style="color:var(--fg-bright)">${data.chunks}</span></p>`;
      addEntry(cmd, html, null, null, true, false);
    } catch (e) {
      hideThinking();
      addEntry(cmd, "could not fetch config: " + escapeHtml(e.message), null, null, false, true);
    }
    return true;
  }

  if (cmd === "/sources") {
    showThinking();
    try {
      const res = await fetch("/api/sources");
      const data = await res.json();
      hideThinking();
      let html = `<strong>indexed files (${data.count})</strong>`;
      html += "<ul>" + data.files.map((f) => `<li>${escapeHtml(f)}</li>`).join("") + "</ul>";
      addEntry(cmd, html, null, null, true, false);
    } catch (e) {
      hideThinking();
      addEntry(cmd, "could not fetch sources: " + escapeHtml(e.message), null, null, false, true);
    }
    return true;
  }

  return false;
}

// --- Query ---

async function sendQuery(query) {
  showThinking();
  try {
    const res = await fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    const data = await res.json();
    hideThinking();

    if (data.detail) {
      addEntry(query, escapeHtml(data.detail), null, null, false, true);
      return;
    }

    addEntry(query, renderMarkdown(data.answer), data.elapsed, data.sources, false, false);
  } catch (e) {
    hideThinking();
    addEntry(query, "error: " + escapeHtml(e.message), null, null, false, true);
  }
}

// --- Input handler ---

input.addEventListener("keydown", async (e) => {
  const history = getHistory();

  // ── Tab autocomplete ──
  if (e.key === "Tab") {
    e.preventDefault();
    const val = input.value.trimStart();
    if (val.startsWith("/")) {
      const match = COMMANDS.find((c) => c.startsWith(val.toLowerCase()));
      if (match) input.value = match;
    }
    return;
  }

  // ── Escape ──
  if (e.key === "Escape") {
    input.value = "";
    historyIndex = -1;
    return;
  }

  // ── Arrow Up ──
  if (e.key === "ArrowUp") {
    e.preventDefault();
    if (history.length === 0) return;
    if (historyIndex === -1) {
      historyDraft = input.value;
      historyIndex = history.length - 1;
    } else if (historyIndex > 0) {
      historyIndex--;
    }
    input.value = history[historyIndex];
    return;
  }

  // ── Arrow Down ──
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (historyIndex === -1) return;
    if (historyIndex < history.length - 1) {
      historyIndex++;
      input.value = history[historyIndex];
    } else {
      historyIndex = -1;
      input.value = historyDraft;
    }
    return;
  }

  // ── Enter ──
  if (e.key === "Enter") {
    const query = input.value.trim();
    if (!query) return;

    pushHistory(query);
    historyIndex = -1;
    historyDraft = "";

    input.value = "";
    input.disabled = true;

    const handled = await handleCommand(query.toLowerCase());
    if (!handled) await sendQuery(query);

    input.disabled = false;
    input.focus();
    return;
  }
});

// ── Ctrl+L to clear ──
document.addEventListener("keydown", (e) => {
  // Font size shortcuts
  if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+")) {
    e.preventDefault();
    setFontSize(getFontSize() + FONT_STEP);
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "-") {
    e.preventDefault();
    setFontSize(getFontSize() - FONT_STEP);
  }
  // Ctrl+L clear
  if ((e.ctrlKey || e.metaKey) && e.key === "l") {
    e.preventDefault();
    output.innerHTML = "";
    init();
  }
  // Escape closes preview modal
  if (e.key === "Escape" && !previewOverlay.classList.contains("hidden")) {
    closePreview();
  }
});

// Click anywhere to focus input (but not on toolbar, modal, or sources)
document.addEventListener("click", (e) => {
  if (e.target.closest("#toolbar")) return;
  if (e.target.closest("#preview-overlay")) return;
  if (e.target.closest(".src-item")) return;
  if (!input.disabled) input.focus();
});

// --- Init ---

async function init() {
  try {
    const res = await fetch("/api/config");
    const data = await res.json();
    addHeader(data.chunks, data.notes_path);
  } catch {
    addHeader("?", "~/Documents");
  }
  input.placeholder = 'Ask a question about your notes…';
  input.focus();
}

init();
