import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync, readdirSync } from "node:fs";

// Measured on the live site: LCP 6.6s on /ar/campaigns, 7.6s in the sessions Clarity flagged for
// dead clicks — where rage clicks run eight times higher. The taps were not landing on broken
// buttons; the page was too slow to answer them.

const read = (p: string) => readFileSync(p, "utf8");

test("the campaigns listing loads its first row of photos eagerly", () => {
  // priority={isFeatured} alone meant a listing page, which has no featured card, lazy-loaded
  // every photo — including the one that fills a phone screen.
  const listing = read("app/[locale]/_components/CampaignsPageContent.tsx");
  assert.match(listing, /<CampaignCard[^>]*priority=\{index < 3\}/);

  const category = read("app/[locale]/category/[id]/_components/MainPage.tsx");
  assert.match(category, /<CampaignCard[^>]*priority=\{index < 3\}/);
});

test("a prioritised card photo is also marked high priority to the browser", () => {
  const card = read("app/[locale]/_components/CampaignCard.tsx");
  assert.match(card, /priority=\{isFeatured \|\| priority\}/);
  assert.match(card, /fetchPriority=\{isFeatured \|\| priority \? "high" : undefined\}/);
});

test("every locale flag is served from this site, not a third-party CDN", () => {
  // These were the first two images in the document on every page: a DNS lookup, a TLS handshake
  // and a round trip to jsdelivr before any campaign photo could start.
  const locales = ["sa", "us", "fr", "tr", "id", "pt", "es", "de"];
  for (const code of locales) {
    assert.ok(existsSync(`public/flags/${code}.svg`), `public/flags/${code}.svg is missing`);
  }
});

test("the locale flags stay small enough to be worth self-hosting", () => {
  const total = readdirSync("public/flags")
    .filter((f) => f.endsWith(".svg"))
    .reduce((sum, f) => sum + readFileSync(`public/flags/${f}`).length, 0);
  assert.ok(total < 40_000, `flags total ${total} bytes — too heavy to inline-serve`);
});

test("the language selector does not reach for the CDN", () => {
  const selector = read("components/LanguageSelector.tsx");
  assert.ok(!selector.includes("react-country-flag"), "imports the CDN-backed flag component");
  assert.match(selector, /LocaleFlag/);
});

test("the navbar fetches its logo once, not once per breakpoint", () => {
  // Two <Image>s of the same file, one hidden at each breakpoint. A hidden image is still
  // downloaded, and next/image requests a different width per element.
  const navbar = read("components/Navbar.tsx");
  const logoImages = navbar.match(/<Image\s+src=\{LOGO/g) ?? [];
  assert.equal(logoImages.length, 1, `navbar renders ${logoImages.length} logo images`);
  assert.ok(!navbar.includes("LOGO_MOBILE_URL"), "a second logo constant is still around");
});
