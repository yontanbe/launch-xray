import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { buildPosts, page } from "./fixtures/make.js";
import { renderChart } from "../extension/chart.js";
import { analyze } from "../extension/analysis.js";

const extractSrc = readFileSync(new URL("../extension/extract.js", import.meta.url), "utf8");

function load(kind) {
  const d = buildPosts(kind);
  const url = `https://x.com/launchco/status/${d.focalId}/quotes`;
  const dom = new JSDOM(page(d), { url, runScripts: "outside-only" });
  dom.window.eval(extractSrc);
  return { d, dom, out: dom.window.LXR.extract(dom.window.document, url) };
}

test("extracts every quote, skips the ad and the quoted original", () => {
  const { d, out } = load("seeded");
  assert.equal(out.kind, "quotes");
  assert.equal(out.focalId, d.focalId);
  assert.equal(out.focalTime, d.launch);
  assert.equal(out.items.length, d.posts.length);
  assert.ok(!out.items.some((i) => i.text === "Buy now"));
});

test("reads handle, text, time and paid label", () => {
  const { d, out } = load("seeded");
  const first = out.items[0], src = d.posts[0];
  assert.equal(first.handle, src.handle);
  assert.equal(first.text, src.text);
  assert.equal(first.time, src.time);
  assert.equal(out.items.filter((i) => i.paid).length, 31);
});

test("page kinds", () => {
  const { dom } = load("organic");
  const L = dom.window.LXR;
  assert.equal(L.pageKind("https://x.com/a/status/123456/quotes"), "quotes");
  assert.equal(L.pageKind("https://x.com/a/status/123456"), "replies");
  assert.equal(L.pageKind("https://x.com/home"), "other");
  assert.equal(L.postIdFromUrl("https://twitter.com/a/statuses/1234567"), "1234567");
});

test("Hebrew paid label is detected", () => {
  const html = `<article data-testid="tweet"><a href="/u/status/1800000000000000000"><time datetime="2024-06-10T00:00:00Z">x</time></a><span>שיתוף פעולה בתשלום</span><div data-testid="tweetText">היי</div></article>`;
  const dom = new JSDOM(html, { url: "https://x.com/a/status/1700000000000000000/quotes", runScripts: "outside-only" });
  dom.window.eval(extractSrc);
  const out = dom.window.LXR.extract(dom.window.document, dom.window.location.href);
  assert.equal(out.items[0].paid, true);
});

test("chart renders bars, paid bars and the burst band", () => {
  const { d } = load("seeded");
  const r = analyze({ focalTime: d.launch, items: d.posts, now: d.launch + 12 * 3600_000 });
  const dom = new JSDOM(`<svg id="c"></svg>`);
  const svg = renderChart(dom.window.document.getElementById("c"), r, dom.window.document);
  assert.ok(svg.querySelectorAll('[data-role="bar"]').length >= 6);
  assert.ok(svg.querySelectorAll('[data-role="paid"]').length >= 3);
  assert.equal(svg.querySelectorAll('[data-role="burst"]').length, 1);
});
