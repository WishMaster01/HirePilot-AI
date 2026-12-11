import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

const browserPath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!browserPath) {
  console.error("No Chromium/Chrome/Edge executable found. Set CHROME_PATH to run browser E2E.");
  process.exit(1);
}

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:5173";
const CDP_PORT = Number(process.env.E2E_CDP_PORT || 9224);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || "Runtime evaluation failed");
    }
    return res.result?.value;
  }
  close() {
    this.ws.close();
  }
}

async function main() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "hirepilot-e2e-"));
  const proc = spawn(
    browserPath,
    [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--window-size=1280,800",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let cdp;
  try {
    let targets = null;
    for (let i = 0; i < 30; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
        targets = await res.json();
        if (targets?.length) break;
      } catch {}
      await delay(250);
    }
    if (!targets?.length) throw new Error("CDP endpoint did not start");
    cdp = new CDPClient((targets.find((t) => t.type === "page") || targets[0]).webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    const runtimeErrors = [];
    cdp.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === "Runtime.exceptionThrown") {
        runtimeErrors.push(msg.params.exceptionDetails?.text || "Runtime exception");
      }
    });

    for (const route of ["/", "/auth"]) {
      await cdp.send("Page.navigate", { url: `${BASE_URL}${route}` });
      await delay(900);
      const result = await cdp.evaluate(`(() => ({
        path: location.pathname,
        hasRootText: Boolean(document.getElementById('root')?.innerText?.trim().length),
        hasErrorBoundary: document.body.innerText.includes('This page could not be displayed'),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        hasSkipLink: Boolean(document.querySelector('a[href="#main-content"]')),
      }))()`);
      if (!result.hasRootText || result.hasErrorBoundary || result.overflow) {
        throw new Error(`Browser smoke failed on ${route}: ${JSON.stringify(result)}`);
      }
      console.log("Browser E2E check passed:", result);
    }

    if (runtimeErrors.length) {
      throw new Error(`Uncaught browser runtime errors: ${runtimeErrors.join("; ")}`);
    }
  } finally {
    if (cdp) cdp.close();
    proc.kill("SIGKILL");
    await delay(200);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
