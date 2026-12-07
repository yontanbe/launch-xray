// Generates X-like Quotes pages for tests and for the demo GIF.
// Usage: node test/fixtures/make.js   (writes seeded.html and organic.html next to this file)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EPOCH = 1288834974657n;
export const snowflake = (ms, seq = 0) => (((BigInt(ms) - EPOCH) << 22n) | BigInt(seq)).toString();

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const TEMPLATES = [
  "This is the tool I wish I had last year. Just tried it and it changed how my team ships",
  "Huge launch today, this is going to change how developers build with AI agents",
  "Been using the beta for weeks, honestly the best developer tool launch of the year",
];
const ORGANIC = [
  "interesting, how does this compare to what we have now?", "pricing page is confusing tbh", "tried it, onboarding broke on safari",
  "finally someone built this", "is there a self hosted version", "ok the demo video is clean", "what models does it use under the hood",
  "our team will try it next sprint", "skeptical but curious", "this feels like a wrapper", "congrats on shipping!", "docs are thin",
  "love the CLI", "any benchmarks?", "the free tier is generous", "waitlist again?", "big if true", "will this work offline",
];

const VOCAB = ("agent api app beta build cli cloud code compare cost demo dev docs eval fast feature free model infra latency launch "
  + "local open pricing prompt rag safari scale sdk ship slow stack support team test token tool ui ux vendor waitlist workflow "
  + "nice meh wow hmm really maybe soon later today why how what love hate need want tried broke works").split(" ");
const sentence = (r) => Array.from({ length: 8 + Math.floor(r() * 6) }, () => VOCAB[Math.floor(r() * VOCAB.length)]).join(" ");

export function buildPosts(kind, { launch = Date.UTC(2026, 11, 1, 16, 0, 0), seed = 1 } = {}) {
  const r = rng(seed), posts = [];
  let seq = 0;
  const add = (minute, text, paid, handle) => {
    const t = Math.round(launch + minute * 60_000);
    posts.push({ id: snowflake(t, seq++ % 4096), time: t, minute, text, paid, handle });
  };
  if (kind === "seeded") {
    // 84 quotes between minute 15 and 45, 31 labelled Paid partnership, many on 3 templates.
    for (let i = 0; i < 84; i++) {
      const m = 15 + (30 * i) / 83;
      const tpl = i % 3 === 0 || i < 30;
      add(m, tpl ? TEMPLATES[i % 3] + (r() < 0.5 ? " 🔥" : "") : ORGANIC[i % ORGANIC.length], i % 8 < 3 && i < 83 && posts.filter((p) => p.paid).length < 31, `growth_acct_${i}`);
    }
    for (let i = 0; i < 26; i++) add(60 + r() * 600, ORGANIC[(i * 7) % ORGANIC.length], false, `user_${i}`);
  } else {
    // Organic: steady decay over 10 hours, varied text, nobody paid.
    for (let i = 0; i < 110; i++) add(-Math.log(1 - r() * 0.98) * 140, sentence(r), false, `person_${i}`);
  }
  return { launch, focalId: snowflake(launch, 7), posts: posts.sort((a, b) => a.time - b.time) };
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function article(p, focal) {
  const paid = p.paid ? `<div><span>Paid partnership</span></div>` : "";
  return `<article data-testid="tweet" role="article">
  <div data-testid="User-Name"><a href="/${p.handle}"><span>${p.handle}</span></a><a href="/${p.handle}"><span>@${p.handle}</span></a>
    <a href="/${p.handle}/status/${p.id}"><time datetime="${new Date(p.time).toISOString()}">Dec 1</time></a></div>
  ${paid}
  <div data-testid="tweetText" lang="en"><span>${esc(p.text)}</span></div>
  <div role="link"><div><span>Launch Co</span><span>@launchco</span><time datetime="${new Date(focal.launch).toISOString()}">Dec 1</time></div><div>Introducing our new product</div></div>
</article>`;
}

export function page({ launch, focalId, posts }) {
  const ad = `<article data-testid="tweet"><div data-testid="placementTracking"><a href="/brand/status/1999999999999999999"><time datetime="2026-12-01T16:20:00.000Z">x</time></a><span>Ad</span></div><div data-testid="tweetText">Buy now</div></article>`;
  const body = posts.map((p) => article(p, { launch })).join("\n");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Quotes / X</title></head><body>
<main role="main"><div aria-label="Timeline: Quotes">${ad}\n${body}</div></main></body></html>`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = dirname(fileURLToPath(import.meta.url));
  for (const kind of ["seeded", "organic"]) {
    const d = buildPosts(kind);
    writeFileSync(join(dir, `${kind}.html`), page(d));
    writeFileSync(join(dir, `${kind}.meta.json`), JSON.stringify({ focalId: d.focalId, launch: d.launch, n: d.posts.length }));
  }
  console.log("fixtures written");
}
