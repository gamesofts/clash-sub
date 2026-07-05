export const PAGE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>节点转 Clash 订阅</title>
  <meta name="description" content="将常见代理节点链接转换为 Mihomo Clash 订阅 URL">
  <link rel="stylesheet" href="/app.css">
  <script src="/app.js" defer></script>
</head>
<body>
  <main class="shell">
    <header class="header">
      <svg class="mark" aria-hidden="true" viewBox="0 0 48 48" fill="none">
        <path d="M7 14h11c5 0 8 3 8 8s-3 8-8 8h-4c-4 0-6 2-6 6v2" />
        <path d="m31 18-6 6 6 6M39 18l6 6-6 6" />
      </svg>
      <div>
        <h1>节点转 Clash 订阅</h1>
        <p>粘贴节点链接，一行一个</p>
      </div>
    </header>

    <form id="generator" novalidate>
      <label for="nodes">节点链接</label>
      <textarea
        id="nodes"
        name="nodes"
        spellcheck="false"
        autocomplete="off"
        placeholder="支持 ss://、ssr://、vmess://、vless://、trojan://、hysteria://、hysteria2://、hy2://、tuic://"
        required
      ></textarea>
      <p class="helper">最多 50 个节点，原文不超过 10 KB。链接仅用于生成订阅 URL，不会存储。</p>
      <p id="error" class="error" role="alert" hidden></p>
      <button class="primary" type="submit">生成订阅 URL</button>

      <section class="result" aria-labelledby="result-label">
        <label id="result-label" for="subscription-url">订阅 URL</label>
        <div class="result-row">
          <input id="subscription-url" type="url" readonly aria-describedby="copy-status">
          <button id="copy" class="secondary" type="button" disabled>复制</button>
        </div>
        <p id="copy-status" class="status" aria-live="polite"></p>
      </section>
    </form>
  </main>
  <footer>为 Mihomo 生成配置 · 无存储</footer>
</body>
</html>`;

export const PAGE_CSS = `:root {
  color-scheme: light;
  --accent: #1459ed;
  --accent-hover: #0b49cf;
  --border: #c7ced9;
  --muted: #687385;
  --text: #111827;
  --danger: #c0262d;
  font-family: Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI",
    "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}

* { box-sizing: border-box; }

html {
  min-width: 320px;
  background: #fff;
}

body {
  min-height: 100vh;
  margin: 0;
  color: var(--text);
  background: #fff;
  display: flex;
  flex-direction: column;
}

button,
input,
textarea {
  font: inherit;
}

.shell {
  width: min(1080px, calc(100% - 48px));
  margin: 0 auto;
  padding: 50px 0 42px;
  flex: 1;
}

.header {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: 16px;
  margin-bottom: 34px;
}

.mark {
  width: 46px;
  height: 46px;
  color: var(--accent);
  stroke: currentColor;
  stroke-width: 3.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: 0 0 auto;
}

h1 {
  margin: 0;
  font-size: clamp(32px, 4vw, 48px);
  line-height: 1.08;
  letter-spacing: -0.035em;
  font-weight: 750;
}

.header p {
  margin: 12px 0 0;
  color: var(--muted);
  font-size: 18px;
  line-height: 1.5;
  text-align: center;
}

label {
  display: block;
  margin-bottom: 12px;
  font-size: 17px;
  line-height: 1.4;
  font-weight: 700;
}

textarea,
input {
  width: 100%;
  color: var(--text);
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
  outline: none;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}

textarea {
  display: block;
  min-height: 270px;
  resize: vertical;
  padding: 18px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 15px;
  line-height: 1.65;
}

textarea::placeholder,
input::placeholder {
  color: #929baa;
}

textarea:focus,
input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgb(20 89 237 / 14%);
}

.helper,
.error,
.status {
  font-size: 15px;
  line-height: 1.6;
}

.helper {
  margin: 14px 0 20px;
  color: var(--muted);
}

.error {
  margin: -8px 0 16px;
  color: var(--danger);
  font-weight: 600;
}

button {
  min-height: 56px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-size: 16px;
  line-height: 1;
  font-weight: 700;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

button:focus-visible {
  outline: 3px solid rgb(20 89 237 / 24%);
  outline-offset: 2px;
}

.primary {
  width: 100%;
  color: #fff;
  background: var(--accent);
}

.primary:hover {
  background: var(--accent-hover);
}

.result {
  margin-top: 34px;
}

.result-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 110px;
  gap: 12px;
}

.result-row input {
  min-height: 56px;
  padding: 0 14px;
  font-size: 14px;
}

.secondary {
  color: var(--accent);
  background: #fff;
  border-color: var(--border);
}

.secondary:hover:not(:disabled) {
  border-color: var(--accent);
}

.secondary:disabled {
  color: #9ba3af;
  background: #f5f6f8;
  cursor: not-allowed;
}

.status {
  min-height: 23px;
  margin: 7px 0 0;
  color: var(--muted);
}

footer {
  padding: 22px 24px 28px;
  color: var(--muted);
  border-top: 1px solid #e8ebf0;
  font-size: 14px;
  line-height: 1.5;
  text-align: center;
}

@media (max-width: 640px) {
  .shell {
    width: min(100% - 32px, 520px);
    padding: 44px 0 32px;
  }

  .header {
    justify-content: flex-start;
    gap: 11px;
    margin-bottom: 36px;
  }

  .mark {
    width: 40px;
    height: 40px;
  }

  h1 {
    font-size: clamp(27px, 8.2vw, 36px);
    white-space: nowrap;
  }

  .header p {
    margin-top: 8px;
    font-size: 15px;
    text-align: left;
  }

  textarea {
    min-height: 300px;
    padding: 15px;
    font-size: 14px;
  }

  .helper {
    margin-bottom: 18px;
  }

  .result {
    margin-top: 30px;
  }

  .result-row {
    grid-template-columns: minmax(0, 1fr) 78px;
    gap: 9px;
  }

  button,
  .result-row input {
    min-height: 50px;
  }

  footer {
    padding-block: 20px 24px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
  }
}`;

export const PAGE_SCRIPT = `(() => {
  "use strict";

  const form = document.querySelector("#generator");
  const nodes = document.querySelector("#nodes");
  const output = document.querySelector("#subscription-url");
  const copy = document.querySelector("#copy");
  const error = document.querySelector("#error");
  const status = document.querySelector("#copy-status");
  const encoder = new TextEncoder();

  function encodeBase64Url(value) {
    const bytes = encoder.encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary)
      .replace(/\\+/g, "-")
      .replace(/\\//g, "_")
      .replace(/=+$/g, "");
  }

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
    output.value = "";
    copy.disabled = true;
    status.textContent = "";
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const lines = nodes.value
      .split(/\\r?\\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const normalized = lines.join("\\n");
    if (lines.length === 0) {
      showError("请至少提供一个节点链接");
      nodes.focus();
      return;
    }
    if (lines.length > 50) {
      showError("节点数量不能超过 50 个");
      return;
    }
    if (encoder.encode(normalized).byteLength > 10 * 1024) {
      showError("节点原文不能超过 10 KB");
      return;
    }

    error.hidden = true;
    error.textContent = "";
    const url = new URL("/sub", window.location.origin);
    url.searchParams.set("data", encodeBase64Url(normalized));
    output.value = url.href;
    copy.disabled = false;
    status.textContent = "订阅 URL 已生成";
  });

  copy.addEventListener("click", async () => {
    if (!output.value) return;
    try {
      await navigator.clipboard.writeText(output.value);
      status.textContent = "已复制";
    } catch {
      output.focus();
      output.select();
      status.textContent = "请按系统快捷键复制";
    }
  });
})();`;
