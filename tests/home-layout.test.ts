import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HOME_SECTION_IDS,
  HOME_TOGGLE_ONLY_IDS,
  defaultHomeLayout,
  isHomeSectionVisible,
  parseHomeLayout,
  validateHomeLayoutBody,
  visibleHomeSections,
} from "../lib/home-layout";

/**
 * The homepage's order was hardcoded, so changing it needed a developer and a deploy — and
 * `/dashboard/homepage-layout` was already in the sidebar and the permission table, pointing at
 * a page that did not exist and answered 404.
 *
 * The rule that matters most: reading is TOLERANT and writing is STRICT. A malformed stored row
 * must never blank the association's front page, and a half-valid save must be refused rather
 * than silently repaired into something other than what the admin pressed Save on.
 */

test("the defaults are the page exactly as it was", () => {
  const layout = defaultHomeLayout();
  assert.deepEqual(visibleHomeSections(layout), [...HOME_SECTION_IDS]);
  for (const id of HOME_TOGGLE_ONLY_IDS) assert.equal(layout.toggles[id], true);
});

test("an unreadable row falls back to the defaults rather than an empty page", () => {
  for (const raw of [null, undefined, "x", 7, [], { sections: "nope" }]) {
    assert.deepEqual(visibleHomeSections(parseHomeLayout(raw)), [...HOME_SECTION_IDS], JSON.stringify(raw));
  }
});

test("a stored order is honoured", () => {
  const stored = {
    sections: [
      { id: "posts", enabled: true },
      { id: "campaigns", enabled: true },
      { id: "categories", enabled: false },
    ],
  };
  const layout = parseHomeLayout(stored);
  assert.deepEqual(layout.sections.slice(0, 3).map((s) => s.id), ["posts", "campaigns", "categories"]);
  assert.equal(isHomeSectionVisible(layout, "categories"), false);
});

test("a section added to the code after the row was saved still appears", () => {
  // Otherwise shipping a new section would require every site to re-save its layout, and until
  // it did the section would be invisible with nothing to explain why.
  const layout = parseHomeLayout({ sections: [{ id: "posts", enabled: true }] });
  assert.equal(layout.sections.length, HOME_SECTION_IDS.length);
  for (const id of HOME_SECTION_IDS) assert.ok(layout.sections.some((s) => s.id === id), id);
  assert.equal(layout.sections[0].id, "posts", "the stored order still leads");
});

test("an id the code no longer has is dropped, and a duplicate is kept once", () => {
  const layout = parseHomeLayout({
    sections: [{ id: "reels", enabled: true }, { id: "posts", enabled: true }, { id: "posts", enabled: false }],
  });
  assert.equal(layout.sections.filter((s) => s.id === "posts").length, 1);
  assert.ok(!layout.sections.some((s) => (s.id as string) === "reels"));
  // The first entry wins, so a duplicate cannot flip a section off.
  assert.equal(isHomeSectionVisible(layout, "posts"), true);
});

test("only an explicit false hides a section", () => {
  for (const value of [undefined, null, 0, "false", "", 1]) {
    const layout = parseHomeLayout({ sections: [{ id: "posts", enabled: value }] });
    assert.equal(isHomeSectionVisible(layout, "posts"), true, JSON.stringify(value));
  }
  assert.equal(isHomeSectionVisible(parseHomeLayout({ sections: [{ id: "posts", enabled: false }] }), "posts"), false);
});

test("the ticker toggle reads the same way", () => {
  assert.equal(parseHomeLayout({ toggles: { ticker: false } }).toggles.ticker, false);
  assert.equal(parseHomeLayout({ toggles: { ticker: "false" } }).toggles.ticker, true);
  assert.equal(parseHomeLayout({ toggles: {} }).toggles.ticker, true);
});

test("a complete, well-formed save is accepted", () => {
  const body = { sections: HOME_SECTION_IDS.map((id) => ({ id, enabled: true })), toggles: { ticker: false } };
  const checked = validateHomeLayoutBody(body);
  assert.ok(checked.ok);
  assert.equal(checked.value.toggles.ticker, false);
});

test("a save is refused rather than repaired", () => {
  const full = HOME_SECTION_IDS.map((id) => ({ id, enabled: true }));
  const cases: Array<[unknown, string]> = [
    [null, "INVALID_BODY"],
    [{}, "SECTIONS_REQUIRED"],
    [{ sections: full.slice(1) }, "SECTION_COUNT_MISMATCH"],
    [{ sections: [...full.slice(1), { id: "reels", enabled: true }] }, "UNKNOWN_SECTION"],
    [{ sections: [...full.slice(1), { id: full[1].id, enabled: true }] }, "DUPLICATE_SECTION"],
    [{ sections: full.map((s, i) => (i ? s : { id: s.id, enabled: "yes" })) }, "INVALID_ENABLED"],
    [{ sections: full, toggles: { ticker: "yes" } }, "INVALID_TOGGLE"],
    [{ sections: full.map((s) => ({ ...s, enabled: false })) }, "ALL_SECTIONS_HIDDEN"],
  ];
  for (const [body, expected] of cases) {
    const checked = validateHomeLayoutBody(body);
    assert.equal(checked.ok, false, expected);
    if (!checked.ok) assert.equal(checked.error, expected);
  }
});

test("hiding every section is refused — the homepage is the association's front door", () => {
  const body = { sections: HOME_SECTION_IDS.map((id) => ({ id, enabled: false })) };
  const checked = validateHomeLayoutBody(body);
  assert.equal(checked.ok, false);
});

/* ── The page itself ──────────────────────────────────────────────────────── */

const CONTENT = readFileSync(
  new URL("../app/[locale]/_components/homepage/HomePageContent.tsx", import.meta.url),
  "utf8",
);

test("every section in the list is in the homepage's own map", () => {
  // A section the dashboard can order but the page cannot render is a row that does nothing.
  const map = CONTENT.slice(CONTENT.indexOf("const sectionNodes"), CONTENT.lastIndexOf("return ("));
  for (const id of HOME_SECTION_IDS) {
    assert.match(map, new RegExp(`\\n\\s*${id}:\\s*\\(`), id);
  }
});

test("the hero is rendered outside the ordered list", () => {
  const afterReturn = CONTENT.slice(CONTENT.lastIndexOf("return ("));
  const hero = afterReturn.indexOf("<HeroSlider");
  const ordered = afterReturn.indexOf("visibleHomeSections(layout)");
  assert.ok(hero > 0 && ordered > 0);
  assert.ok(hero < ordered, "the hero stays pinned above the reorderable sections");
  // And it must not be orderable by mistake.
  assert.ok(!(HOME_SECTION_IDS as readonly string[]).includes("hero"));
});

test("the page reads the layout tolerantly", () => {
  assert.match(CONTENT, /parseHomeLayout\(homeLayout\)/);
  // Not validateHomeLayoutBody: a stored row that fails strict validation must still render.
  assert.doesNotMatch(CONTENT, /validateHomeLayoutBody/);
});

test("the sidebar link now reaches a page", () => {
  // The nav entry and the permission rule existed before the page did, so the link 404'd.
  const nav = readFileSync(new URL("../lib/dashboard/nav-config.ts", import.meta.url), "utf8");
  assert.match(nav, /\/dashboard\/homepage-layout/);
  const page = readFileSync(
    new URL("../app/(dashboard)/dashboard/homepage-layout/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(page, /requireDashboardPagePermission\("siteContent"\)/);
});
