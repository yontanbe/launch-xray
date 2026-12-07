// Loads the real extension into Chromium, serves the fixture as https://x.com, opens the popup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { buildPosts, page as fixturePage } from "./fixtures/make.js";

const EXT = join(dirname(fileURLToPath(import.meta.url)), "..", "extension");
const CHROME = process.env.CHROME_PATH || ["/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"].find(existsSync);

async function withExtension(kind, fn) {
  const d = buildPosts(kind);
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "lxr-")), {
    executablePath: CHROME, headless: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  try {
    await ctx.route("https://x.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: fixturePage(d) }));
    const xPage = await ctx.newPage();
    await xPage.goto(`https://x.com/launchco/status/${d.focalId}/quotes`);
    // The extension has no service worker; read its id from the extensions page.
    const extPage = await ctx.newPage();
    await extPage.goto("chrome://extensions");
    await extPage.waitForTimeout(500);
    const id = await extPage.evaluate(async () => (await chrome.management.getAll()).find((e) => e.name === "Launch X-Ray").id);
    await extPage.goto(`chrome-extension://${id}/popup.html`);
    // Without the "tabs" permission URLs are hidden, so ask each tab's content script.
    const tabId = await extPage.evaluate(async () => {
      for (const t of await chrome.tabs.query({})) {
        try { const r = await chrome.tabs.sendMessage(t.id, { type: "lxr:get" }); if (r && r.focalId) return t.id; } catch {}
      }
      return null;
    });
    assert.ok(tabId, "content script answered");
    await extPage.waitForTimeout(500);
    await extPage.goto(`chrome-extension://${id}/popup.html?tabId=${tabId}`);
    await extPage.waitForSelector("#res:not([hidden])", { timeout: 10000 });
    await fn(extPage, d);
  } finally {
    await ctx.close();
  }
}

test("seeded launch shows a strong score, the burst and the paid labels", { skip: !CHROME && "no chromium" }, async () => {
  await withExtension("seeded", async (p) => {
    const score = Number(await p.textContent("#num"));
    const signals = await p.$$eval("#signals li", (els) => els.map((e) => e.textContent));
    assert.ok(score >= 60, `score ${score}`);
    assert.ok(signals.some((s) => /Burst of 84 posts between minute 15 and 45/.test(s)), signals.join("\n"));
    assert.ok(signals.some((s) => /31 of 110 posts carry a Paid partnership label/.test(s)));
    assert.ok((await p.$$('#chart [data-role="paid"]')).length >= 3);
    await p.screenshot({ path: join(tmpdir(), "lxr-seeded.png") });
    await p.click("#lang");
    assert.match(await p.textContent("#label"), /סימני תיאום חזקים/);
  });
});

test("organic launch stays organic", { skip: !CHROME && "no chromium" }, async () => {
  await withExtension("organic", async (p) => {
    assert.ok(Number(await p.textContent("#num")) < 30);
    assert.match(await p.textContent("#label"), /organic/i);
  });
});
