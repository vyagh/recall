const output = document.getElementById("output");
const input  = document.getElementById("input");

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

function addEntry(query, answer) {
  const entry = document.createElement("div");
  entry.className = "entry";
  entry.innerHTML = `
    <div class="query-line">
      <span class="q-prompt">&gt;</span>
      <span class="q-text">${escapeHtml(query)}</span>
    </div>
    <div class="answer">${escapeHtml(answer)}</div>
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
    addEntry(query, data.answer || "(no answer)");
  } catch (e) {
    addEntry(query, "error: " + e.message);
  }
}

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const q = input.value.trim();
    if (!q) return;
    input.value = "";
    input.disabled = true;
    sendQuery(q).finally(() => {
      input.disabled = false;
      input.focus();
    });
  }
});

document.addEventListener("click", () => {
  if (!input.disabled) input.focus();
});
