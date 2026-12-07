import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { analyze, bestWindow, duplicateClusters, jaccard, shingles, toCSV } from "../extension/analysis.js";
import { buildPosts, snowflake } from "./fixtures/make.js";

const sandbox = {};
vm.runInNewContext(readFileSync(new URL("../extension/extract.js", import.meta.url), "utf8"), sandbox);
const LXR = sandbox.LXR;

const run = (kind) => {
  const d = buildPosts(kind);
  return analyze({ focalTime: d.launch, items: d.posts, now: d.launch + 12 * 3600_000 });
};

test("snowflake ids decode to the creation time", () => {
  const t = Date.UTC(2026, 11, 1, 16, 0, 0);
  assert.equal(LXR.idToTime(snowflake(t, 99)), t);
  assert.equal(LXR.idToTime("1800000000000000000"), 1717988417039); // a real 2024 era id
  assert.equal(LXR.idToTime("not a number"), null);
});

test("seeded launch: burst between minute 15 and 45 with 84 posts", () => {
  const r = run("seeded");
  assert.equal(r.burst.count, 84);
  assert.equal(r.burst.start, 15);
  assert.equal(r.burst.end, 45);
  assert.ok(r.burst.ratio >= 5, `ratio ${r.burst.ratio}`);
  assert.ok(r.signals.some((s) => s.en === "Burst of 84 posts between minute 15 and 45 (" + r.burst.ratio + "x the average rate)"));
});

test("seeded launch: 31 paid partnership labels, all inside the burst", () => {
  const r = run("seeded");
  assert.equal(r.paid, 31);
  assert.equal(r.burst.paid, 31);
  assert.ok(r.signals.some((s) => s.id === "paid" && s.he.includes("31")));
});

test("seeded launch: template wording is clustered", () => {
  const r = run("seeded");
  assert.ok(r.clusters.length >= 3);
  assert.ok(r.clusters[0].size >= 10);
});

test("seeded launch scores strong, organic scores organic", () => {
  const s = run("seeded"), o = run("organic");
  assert.equal(s.label, "strong", JSON.stringify(s.parts));
  assert.ok(s.score >= 60);
  assert.equal(o.label, "organic", JSON.stringify(o.parts));
  assert.ok(o.score < 30);
  assert.equal(o.paid, 0);
  assert.equal(o.clusters.length, 0);
});

test("few posts give not_enough_data, not a verdict", () => {
  const d = buildPosts("seeded");
  const r = analyze({ focalTime: d.launch, items: d.posts.slice(0, 10) });
  assert.equal(r.label, "not_enough_data");
});

test("empty input is safe", () => {
  const r = analyze({ focalTime: Date.now(), items: [] });
  assert.equal(r.n, 0);
  assert.equal(r.label, "not_enough_data");
});

test("histogram covers 5 minute bins and counts paid separately", () => {
  const r = run("seeded");
  assert.equal(r.histogram[0].from, 0);
  assert.equal(r.histogram[1].from, 5);
  assert.equal(r.histogram.reduce((s, b) => s + b.paid, 0), 31);
});

test("bestWindow finds the densest 30 minutes", () => {
  const w = bestWindow([1, 2, 50, 51, 52, 53, 54, 70, 200], 30);
  assert.equal(w.count, 6);
  assert.equal(w.start, 50);
});

test("text similarity ignores links, mentions and punctuation", () => {
  const a = shingles("Huge launch today! https://t.co/x @someone this changes everything");
  const b = shingles("huge launch today, this changes everything @other");
  assert.ok(jaccard(a, b) > 0.6);
  const items = ["a b c d e f", "a b c d e f g", "a b c d e f h", "totally different words here ok"].map((text, i) => ({ text, id: i }));
  assert.equal(duplicateClusters(items)[0].length, 3);
});

test("Hebrew text is tokenized", () => {
  assert.ok(shingles("השקה ענקית היום של כלי חדש").size >= 3);
});

test("CSV escapes quotes and commas", () => {
  const csv = toCSV([{ id: "1", handle: "a", time: 0, paid: true, verified: false, text: 'he said "hi", ok' }]);
  assert.match(csv, /"he said ""hi"", ok"/);
});

test("website copies of analysis.js and chart.js match the extension", () => {
  for (const f of ["analysis.js", "chart.js"]) {
    assert.equal(readFileSync(new URL(`../docs/${f}`, import.meta.url), "utf8"), readFileSync(new URL(`../extension/${f}`, import.meta.url), "utf8"), f);
  }
});
