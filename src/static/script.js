const output = document.getElementById("output");
const input  = document.getElementById("input");

const COMMANDS = ["/help", "/config", "/sources", "/clear"];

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
  `<p>/clear   clear terminal</p>`;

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
  }
});

input.addEventListener("keydown", async (e) => {
  if (e.key === "Enter") {
    const q = input.value.trim();
    if (!q) return;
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

document.addEventListener("click", (e) => {
  if (!input.disabled && !e.target.closest("#preview-overlay") && !e.target.closest(".src-item")) {
    input.focus();
  }
});
