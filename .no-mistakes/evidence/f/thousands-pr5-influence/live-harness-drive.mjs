import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, extname, resolve } from "node:path";

const [root, site, evidence, work] = process.argv.slice(2);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname.replace(/^\/$/, "/index.html");
  try {
    const base = path.startsWith("/styles/") ? root : site;
    const file = resolve(join(base, path));
    if (!file.startsWith(base)) throw new Error("outside");
    const body = readFileSync(file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
mkdirSync(join(work, "profile"), { recursive: true });
const chrome = spawn("chromium", ["--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--remote-debugging-port=0",
  `--user-data-dir=${join(work, "profile")}`, "--window-size=900,1000", "about:blank"], { stdio: ["ignore", "ignore", "pipe"], detached: true });
let ws, seq = 0;
const pending = new Map();
const out = [];
let current = null, failed = 0;
const log = (s) => { out.push(s); console.log(s); };
try {
  const port = await new Promise((r, j) => {
    let buf = ""; const t = setTimeout(() => j(new Error("chromium did not start: " + buf)), 90000);
    chrome.stderr.on("data", (d) => { buf += d; const m = /ws:\/\/127\.0\.0\.1:(\d+)\//.exec(buf); if (m) { clearTimeout(t); r(m[1]); } });
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (e) => { const m = JSON.parse(e.data); const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); } };
  const send = (method, params = {}) => new Promise((r, j) => { pending.set(++seq, { r, j }); ws.send(JSON.stringify({ id: seq, method, params })); });
  const js = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (expr) => { for (let i = 0; i < 400; i++) { if (await js(expr).catch(() => false)) return; await sleep(25); } throw new Error("timeout: " + expr); };
  const open = async (user = "gm", reset = false) => {
    if (reset) { await send("Page.navigate", { url: base + "?user=gm" }); await until("window.__ready===true"); await js("localStorage.clear()"); }
    await send("Page.navigate", { url: "about:blank" }); await until("location.href==='about:blank'");
    await send("Page.navigate", { url: base + "?user=" + user }); await until("window.__ready===true");
  };
  const shot = async (name, last = 0) => {
    // Optionally show only the newest N chat messages so the capture stays readable.
    if (last) await js(`[...document.querySelectorAll('#log li')].forEach((li,i,a)=>li.style.display=i<a.length-${last}?'none':'')`);
    await sleep(60);
    const dlg = await js("!!document.querySelector('dialog')");
    const params = dlg ? {} : { captureBeyondViewport: true };
    const r = await send("Page.captureScreenshot", params);
    writeFileSync(join(evidence, name), Buffer.from(r.data, "base64"));
    if (last) await js("[...document.querySelectorAll('#log li')].forEach(li=>li.style.display='')");
    log(`   screenshot: ${name}`);
  };
  const chat = async (text) => {
    await js("document.getElementById('chat').focus()");
    await send("Input.insertText", { text });
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await sleep(60);
  };
  const set = (name, value) => js(`(()=>{const e=document.querySelector('dialog [name="${name}"]'); if(!e) throw new Error('no field ${name}'); e.value=${JSON.stringify(String(value))}; if(e.value!==${JSON.stringify(String(value))}) throw new Error('value ${value} not offered by ${name}'); e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const dlgOpen = async (cmd = "/influence") => { await chat(cmd); await until("!!document.querySelector('dialog')"); };
  const submit = async () => { await js("document.querySelector('dialog button[data-action=submit]').click()"); await sleep(120); };
  const close = async () => { await js("document.querySelector('dialog button[data-action=close]').click()"); await sleep(40); };
  const state = () => js("JSON.parse(localStorage.getItem('thousands.influenceState')??'{}')");
  const fig = async (id) => (await state()).figures?.[id] ?? { ip: 0 };
  const ip = async (id) => (await fig(id)).ip;
  const msgs = () => js("JSON.parse(localStorage.getItem('messages')??'[]')");
  const lastId = async () => (await msgs()).at(-1)?.id;
  const text = (id) => js(`document.querySelector('li[data-id="${id}"]')?.innerText ?? ''`);
  const card = (id) => js(`document.querySelector('li[data-id="${id}"] .thousands-influence')?.innerText ?? ''`);
  const hasApply = (id) => js(`!!document.querySelector('li[data-id="${id}"] .thousands-influence button')`);
  const apply = async (id) => { if (!(await hasApply(id))) throw new Error("no Apply button on " + id + ": " + await text(id)); await js(`document.querySelector('li[data-id="${id}"] .thousands-influence button').click()`); await sleep(100); };
  const gm = async (figure, action, value, { encounter = "mzali", doApply = true } = {}) => {
    await dlgOpen(); await set("encounter", encounter); await set("action", action); await set("figure", figure);
    if (value !== undefined) await set("setIp", value);
    await submit(); const id = await lastId(); if (doApply) await apply(id); return id;
  };
  const check = async (action, figure, { outcome = "success", encounter = "mzali", actor = 0, skill, teachers = [], coop, doApply = false } = {}) => {
    await js(`window.__nextOutcome=${JSON.stringify(outcome)}`);
    await dlgOpen(); await set("encounter", encounter); await set("action", action); await set("figure", figure); await set("actor", actor);
    if (skill) await set("skill", skill);
    if (coop) await set("cooperating", coop);
    for (const t of teachers) await js(`(()=>{const b=document.querySelector('dialog input[name=teacher][value=${t}]'); b.checked=true; b.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await submit(); const id = await lastId(); if (doApply) await apply(id); return id;
  };
  const lastRoll = () => js("window.__rolls.at(-1)");
  const ok = (cond, name, detail = "") => { if (!cond) { failed++; current.fail++; } log(`   ${cond ? "ok" : "FAIL"}: ${name}${detail !== "" ? "  [" + (typeof detail === "string" ? detail : JSON.stringify(detail)) + "]" : ""}`); };
  const scenario = async (name, fn) => {
    current = { fail: 0 }; log(`\n== ${name}`);
    try { await open("gm", true); await fn(); const errs = await js("window.__errors"); ok(errs.length === 0, "no page errors", errs.length ? errs : ""); }
    catch (e) { failed++; current.fail++; log("   ERROR " + e.message); }
    log(`   => ${current.fail ? "FAIL" : "PASS"} ${name.split(" ")[0]}`);
  };
  const api = { js, sleep, until, open, shot, chat, set, dlgOpen, submit, close, state, fig, ip, msgs, lastId, text, card, hasApply, apply, gm, check, lastRoll, ok, scenario, log };
  const { run } = await import("./scenarios.mjs");
  log("Product: vite build of src/module.ts at target commit, run in headless Chromium against a disposable Foundry/PF2e host emulator (synthetic actors and degrees).");
  await run(api);
  log(`\nfailed checks: ${failed}`);
} finally {
  writeFileSync(join(evidence, "live-transcript.txt"), out.join("\n") + "\n");
  ws?.close();
  const exited = new Promise((r) => chrome.once("exit", r));
  try { process.kill(-chrome.pid, "SIGKILL"); } catch {}
  await exited;
  server.close();
}
process.exit(failed ? 1 : 0);
