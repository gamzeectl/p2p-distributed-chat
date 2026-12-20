import assert from "node:assert/strict";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { PeerServer } from "peer";
import { createServer } from "vite";
import { startLoopbackStun } from "./loopbackStun.mjs";

const stun = await startLoopbackStun();
const host = "127.0.0.1";
const signaling = await new Promise(resolve => PeerServer({ host, port: 0 }, resolve));
const config = {
  host,
  port: signaling.address().port,
  secure: false,
  config: { iceServers: [{ urls: `stun:${host}:${stun.address().port}` }] },
};
const root = fileURLToPath(new URL("../../", import.meta.url));
const vite = await createServer({
  root, server: { host, port: 0 },
  plugins: [{
    name: "local-signaling-only",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/src/network/peerManager.js")) return;
      assert.ok(code.includes("new Peer()"));
      return code.replace("new Peer()", `new Peer(${JSON.stringify(config)})`);
    },
  }],
});
let browser;
const errors = [];
const peer = (page, name) => page.locator(".peer-item").filter({ hasText: name });

async function join(name) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(12000);
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(vite.resolvedUrls.local[0]);
  await page.fill("#username", name);
  await page.getByText("Enter workspace").click();
  await page.getByText("Network online").waitFor();
  const id = (await page.locator(".user-profile p").innerText()).split(": ")[1];
  return { name, page, id };
}

async function connect(a, b) {
  await a.page.fill("#target-peer", b.id);
  await a.page.locator(".connect-button").click();
  await peer(a.page, b.name).getByText("Direct").waitFor();
  await peer(b.page, a.name).getByText("Direct").waitFor();
}

async function send(a, b, text, route) {
  await peer(a.page, b.name).click();
  await peer(b.page, a.name).click();
  await a.page.getByLabel("Message", { exact: true }).fill(text);
  await a.page.locator(".send-button").click();
  for (const [page, side] of [[a.page, "sent"], [b.page, "received"]]) {
    const bubble = page.locator(`.message.${side}`).filter({ hasText: text });
    await bubble.getByText(route, { exact: true }).waitFor();
    assert.equal(await bubble.count(), 1);
  }
}

try {
  await vite.listen();
  const args = ["--force-webrtc-ip-handling-policy=default_public_interface_only"];
  browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH, args }
    : { channel: "chrome", args });
  const [a, b, c] = await Promise.all(["Gamze", "Azat", "Ege"].map(join));
  await connect(a, b);
  await send(a, b, "Direct test", "Direct");
  console.log("PASS direct messaging");
  await connect(b, c);
  await peer(a.page, c.name).getByText("Relay · 2 hops").waitFor();
  assert.equal(await a.page.locator(".network-summary strong").innerText(), "01");
  await send(a, c, "Merhaba Ege!", "Relay");
  await send(c, a, "Merhaba Gamze!", "Relay");
  await b.page.getByText("Relayed message: Gamze → Azat → Ege.").waitFor();
  assert.equal(await b.page.getByText(/Merhaba/).count(), 0);
  console.log("PASS bidirectional relay, activity and conversation isolation");
  await a.page.locator(".send-button").click();
  await a.page.getByText("Message cannot be empty.").waitFor();
  console.log("PASS empty input rejection");
  // Break the only path from A to C. The app must withdraw the relay.
  const oldId = b.id;
  await b.page.getByLabel("Leave workspace").click();
  await peer(a.page, c.name).waitFor({ state: "detached" });
  await peer(c.page, a.name).waitFor({ state: "detached" });
  await a.page.getByText("No reachable peers.").waitFor();
  await c.page.getByText("No reachable peers.").waitFor();
  await b.page.getByText("Enter workspace").click();
  await b.page.getByText("Network online").waitFor();
  b.id = (await b.page.locator(".user-profile p").innerText()).split(": ")[1];
  assert.equal(await b.page.locator(".message").count(), 0);
  await connect(a, b);
  await connect(b, c);
  assert.notEqual(oldId, b.id);
  await send(a, c, "Recovered path", "Relay");
  for (const { page } of [a, b, c]) {
    assert.equal(await page.locator(".peer-item").count(), 2);
    assert.equal(await page.locator(".peer-item").filter({ hasText: oldId }).count(), 0);
  }
  console.log("PASS relay withdrawal and rejoin");
  await connect(a, c);
  await send(a, c, "Shortcut", "Direct");
  assert.equal(await b.page.locator(".activity-item").filter({ hasText: "Relayed message" }).count(), 1);
  console.log("PASS direct route takes precedence");
  await c.page.getByLabel("Leave workspace").click();
  await peer(a.page, c.name).waitFor({ state: "detached" });
  await peer(b.page, c.name).waitFor({ state: "detached" });
  await send(b, a, "Still connected", "Direct");
  assert.deepEqual(errors, []);
  console.log("PASS disconnect, remaining connection and browser errors check");
} catch (error) {
  console.error(error, errors);
  for (const context of browser?.contexts() ?? []) {
    for (const page of context.pages()) console.error(await page.locator("body").innerText());
  }
  process.exitCode = 1;
} finally {
  await browser?.close();
  await vite.close();
  stun.close();
  signaling.close();
  // PeerServer keeps internal cleanup timers alive after HTTP shutdown.
  process.exit(process.exitCode ?? 0);
}
