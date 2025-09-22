const output = document.getElementById("output");
const input  = document.getElementById("input");

// Font-size controls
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

// Theme toggle
const themeBtn = document.getElementById("theme-toggle");

function getTheme() {
  return localStorage.getItem("recall-theme") || "dark";
}

function setTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  localStorage.setItem("recall-theme", t);
  themeBtn.textContent = t === "light" ? "\u2600" : "\u263E";
}

themeBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  setTheme(getTheme() === "dark" ? "light" : "dark");
});

setTheme(getTheme());

// Query history
const COMMANDS = ["/help", "/config", "/sources", "/clear"];
const HISTORY_MAX = 50;

function getHistory() {
  try { return JSON.parse(localStorage.getItem("recall-history") || "[]"); }
  catch { return []; }
}

function pushHistory(q) {
  const h = getHistory();
  if (h.length > 0 && h[h.length - 1] === q) return;
  h.push(q);
  if (h.length > HISTORY_MAX) h.shift();
  localStorage.setItem("recall-history", JSON.stringify(h));
}

let historyIndex = -1;
let historyDraft = "";

function scrollDown() {
  requestAnimationFrame(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  });
}

function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

function unique(arr) { return [...new Set(arr)]; }

function addEntry(query, answer, isSystem, sources) {
  const entry = document.createElement("div");
  entry.className = "entry";
  const ansClass = isSystem ? "answer system" : "answer";
  
  let sourcesHtml = "";
  if (sources && sources.length > 0) {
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
  
  const hasSources = sources && sources.length > 0;
  entry.innerHTML = `
    <div class="query-line">
      <span class="q-prompt">&gt;</span>
      <span class="q-text">${escapeHtml(query)}</span>
    </div>
    <div class="entry-body${hasSources ? " has-sources" : ""}">
      <div class="answer-col">
        <div class="${ansClass}">${answer}</div>
      </div>
      ${sourcesHtml}
    </div>
  `;
  output.appendChild(entry);
  scrollDown();
}

async function sendQuery(query) {
  try {
    const res = await fetch("/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    const data = await res.json();
    addEntry(query, escapeHtml(data.answer || "(no answer)"), false, data.sources);
  } catch (e) {
    addEntry(query, "error: " + escapeHtml(e.message), false, null);
  }
}

const HELP_HTML =
  `<strong>commands</strong>` +
  `<p>/help    show this help</p>` +
  `<p>/config  show configuration</p>` +
  `<p>/sources list indexed files</p>` +
  `<p>/clear   clear terminal</p>` +
  `<p></p>` +
  `<strong>shortcuts</strong>` +
  `<p>Ctrl +/- text size</p>` +
  `<p>Ctrl L   clear terminal</p>` +
  `<p>Esc      clear input</p>` +
  `<p>Up/Down  query history</p>` +
  `<p>Tab      autocomplete commands</p>`;

async function handleCommand(cmd) {
  if (cmd === "/help") {
    addEntry(cmd, HELP_HTML, true, null);
    return true;
  }

  if (cmd === "/clear") {
    output.innerHTML = "";
    return true;
  }

  if (cmd === "/config") {
    try {
      const res = await fetch("/api/config");
      const data = await res.json();
      const html =
        `<strong>configuration</strong>` +
        `<p>llm         ${escapeHtml(data.llm)}</p>` +
        `<p>embedding   ${escapeHtml(data.embedding)}</p>` +
        `<p>chunk_size  ${data.chunk_size}</p>` +
        `<p>top_k       ${data.top_k}</p>` +
        `<p>notes_path  ${escapeHtml(data.notes_path)}</p>` +
        `<p>chunks      ${data.chunks}</p>`;
      addEntry(cmd, html, true, null);
    } catch (e) {
      addEntry(cmd, "could not fetch config: " + escapeHtml(e.message), false, null);
    }
    return true;
  }

  if (cmd === "/sources") {
    try {
      const res = await fetch("/api/sources");
      const data = await res.json();
      let html = `<strong>indexed files (${data.count})</strong>`;
      html += "<ul>" + data.files.map((f) => `<li>${escapeHtml(f)}</li>`).join("") + "</ul>";
      addEntry(cmd, html, true, null);
    } catch (e) {
      addEntry(cmd, "could not fetch sources: " + escapeHtml(e.message), false, null);
    }
    return true;
  }

  return false;
}

// Source preview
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
    return;
  }
  
  if (e.target.closest("#toolbar")) return;
  if (e.target.closest("#preview-overlay")) return;
  
  if (!input.disabled) {
    input.focus();
  }
});

input.addEventListener("keydown", async (e) => {
  const history = getHistory();
  
  // Tab autocomplete
  if (e.key === "Tab") {
    e.preventDefault();
    const val = input.value.trimStart();
    if (val.startsWith("/")) {
      const match = COMMANDS.find((c) => c.startsWith(val.toLowerCase()));
      if (match) input.value = match;
    }
    return;
  }
  
  // Escape
  if (e.key === "Escape") {
    input.value = "";
    historyIndex = -1;
    return;
  }
  
  // Arrow Up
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
  
  // Arrow Down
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
  
  // Enter
  if (e.key === "Enter") {
    const q = input.value.trim();
    if (!q) return;
    
    pushHistory(q);
    historyIndex = -1;
    historyDraft = "";
    
    input.value = "";
    input.disabled = true;

    if (q.startsWith("/")) {
      const handled = await handleCommand(q.toLowerCase());
      if (!handled) {
        addEntry(q, "unknown command", true, null);
      }
    } else {
      await sendQuery(q);
    }

    input.disabled = false;
    input.focus();
  }
});

// Global keyboard shortcuts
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
  }
  
  // Escape closes preview modal
  if (e.key === "Escape" && !previewOverlay.classList.contains("hidden")) {
    closePreview();
  }
});
