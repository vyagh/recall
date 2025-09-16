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

function addEntry(query, answer, isSystem) {
  const entry = document.createElement("div");
  entry.className = "entry";
  const ansClass = isSystem ? "answer system" : "answer";
  entry.innerHTML = `
    <div class="query-line">
      <span class="q-prompt">&gt;</span>
      <span class="q-text">${escapeHtml(query)}</span>
    </div>
    <div class="${ansClass}">${answer}</div>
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
    addEntry(query, escapeHtml(data.answer || "(no answer)"));
  } catch (e) {
    addEntry(query, "error: " + escapeHtml(e.message));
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
    addEntry(cmd, HELP_HTML, true);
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
      addEntry(cmd, html, true);
    } catch (e) {
      addEntry(cmd, "could not fetch config: " + escapeHtml(e.message));
    }
    return true;
  }

  if (cmd === "/sources") {
    try {
      const res = await fetch("/api/sources");
      const data = await res.json();
      let html = `<strong>indexed files (${data.count})</strong>`;
      html += "<ul>" + data.files.map((f) => `<li>${escapeHtml(f)}</li>`).join("") + "</ul>";
      addEntry(cmd, html, true);
    } catch (e) {
      addEntry(cmd, "could not fetch sources: " + escapeHtml(e.message));
    }
    return true;
  }

  return false;
}

input.addEventListener("keydown", async (e) => {
  if (e.key === "Enter") {
    const q = input.value.trim();
    if (!q) return;
    input.value = "";
    input.disabled = true;

    if (q.startsWith("/")) {
      const handled = await handleCommand(q.toLowerCase());
      if (!handled) {
        addEntry(q, "unknown command", true);
      }
    } else {
      await sendQuery(q);
    }

    input.disabled = false;
    input.focus();
  }
});

document.addEventListener("click", () => {
  if (!input.disabled) input.focus();
});
