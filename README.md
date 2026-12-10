# Launch X-Ray

A Chrome extension that shows how a launch post on X actually spread. One click on a post's Quotes tab gives you:

- A timeline of quotes in 5 minute bins from the moment the post went live
- The biggest 30 minute burst, and how far above the average rate it is
- How many quotes carry X's **Paid partnership** label, and whether they landed inside the burst
- Groups of quotes with near identical wording (copy paste talking points)
- A 0 to 100 signal score: organic, mixed, or strong coordination signals

Website with a live demo: https://yontanbe.github.io/launch-xray/

Example from the test fixture:

> 89. Strong coordination signals.
> Burst of 84 posts between minute 15 and 45 (16.8x the average rate).
> 31 of 110 posts carry a Paid partnership label. 31 of the paid posts landed inside that burst.

## Guides and website

- Website and demo: https://yontanbe.github.io/launch-xray/
- Full guide in English: https://jonathanai.io/blog/launch-xray-chrome-extension
- מדריך מלא בעברית: https://theailazyleader.com/he/blog/launch-xray-viral-launch-x-guide-hebrew
- More free tools: https://github.com/yontanbe/free-tools

## Signals, not proof

Bursts and similar wording also happen naturally: a big account shares a post, a community rallies, people quote the same headline. Paid partnership labels are self declared by the people posting. Launch X-Ray reports measurements. It does not say any company bought anything, and you should not accuse anyone based on it alone.

## Privacy and platform rules

- Reads **only what X already rendered on your screen**. You scroll, it collects.
- No auto scrolling, no clicking, no background requests, no API calls, no scraping.
- Zero permissions. No `tabs`, no host permissions, no storage. Nothing leaves your browser except files you export yourself (CSV or JSON).
- Post times come from the post ID itself (X IDs encode their creation time), so no extra lookups are needed.

## Install (developer mode)

1. Download or clone this repo
2. Open `chrome://extensions`, turn on Developer mode
3. Load unpacked, choose the `extension` folder

## Use

1. Open a launch post on x.com
2. Click its **Quotes** tab (works on replies too)
3. Scroll down to load as many quotes as you want
4. Click the Launch X-Ray icon. Refresh after more scrolling. Hebrew and English UI.

## Tests

```bash
npm install
npm test
```

19 tests:

- Analysis: burst window, paid counts, duplicate clustering (English and Hebrew), scoring of a seeded vs an organic launch, snowflake time decoding, CSV escaping
- Extraction: X-like DOM in jsdom, ads and the quoted original skipped, Hebrew Paid partnership label
- End to end: the real extension loaded into Chromium, x.com served from a fixture, the popup opened and checked in both languages

Set `CHROME_PATH` if Chromium is not at the default Playwright location.

`npm run zip` builds `launch-xray.zip` for the Chrome Web Store.

## License

MIT
