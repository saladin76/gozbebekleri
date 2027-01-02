import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { cssEase, siteDuration, siteEase } from "../lib/design/motion-tokens";

const read = (p: string) => readFileSync(p, "utf8");
const DIALOGS = ["components/DonationDialog.tsx", "components/CartPaymentDialog.tsx"];

test("timings stay short and nothing bounces", () => {
  assert.ok(Math.max(...Object.values(siteDuration)) <= 700);
  for (const [x1, y1, x2, y2] of Object.values(siteEase)) {
    for (const n of [x1, y1, x2, y2]) assert.ok(n >= 0 && n <= 1);
  }
  assert.equal(cssEase("out"), "cubic-bezier(0.22,1,0.36,1)");
});

test("the Motion library stays out of the home page and the navbar", () => {
  for (const f of [
    "components/Navbar.tsx",
    "components/CartSheet.tsx",
    "components/motion/Reveal.tsx",
    "components/motion/ProgressFill.tsx",
    "components/motion/AnimatedNumber.tsx",
    "app/[locale]/_components/CampaignCard.tsx",
    "app/[locale]/_components/homepage/HeroSlider.tsx",
    "app/[locale]/_components/homepage/HomePageContent.tsx",
  ]) {
    assert.doesNotMatch(read(f), /from ["'](motion\/react|framer-motion)["']|step-motion/, f);
  }
  // NumberFlow is fetched after the page, never bundled with it.
  assert.doesNotMatch(read("components/motion/AnimatedNumber.tsx"), /^import (?!type).*@number-flow/m);
});

test("content is hidden only by script, and only after checking it is out of sight", () => {
  for (const f of ["components/motion/Reveal.tsx", "components/motion/ProgressFill.tsx"]) {
    const src = read(f);
    assert.ok(src.indexOf("canAnimateIn(el)) return") < src.indexOf('"waiting"'), f);
    assert.doesNotMatch(src, /data-(reveal|fill)=/, f);
  }
  assert.match(read("lib/motion/in-view.ts"), /prefersReducedMotion\(\)/);
});

test("both checkouts respect a request for less motion", () => {
  for (const f of DIALOGS) assert.match(read(f), /<SiteMotion>\s*<Dialog open=\{isOpen\}/, f);
  assert.match(read("components/motion/step-motion.tsx"), /reducedMotion="user"/);
});

test("the cart checkout, where the charge is confirmed, shows its amounts as plain text", () => {
  assert.doesNotMatch(read("components/CartPaymentDialog.tsx"), /AnimatedNumber/);
  assert.equal(read("components/DonationDialog.tsx").match(/<AnimatedNumber/g)?.length, 1);
});

test("the retired drag libraries are gone", () => {
  const pkg = read("package.json");
  for (const name of ["react-dnd", "react-beautiful-dnd", '"framer-motion"']) assert.ok(!pkg.includes(name), name);
  const used = execSync("grep -rlE \"from ['\\\"](react-dnd|react-beautiful-dnd|framer-motion)\" app components lib || true").toString();
  assert.equal(used.trim(), "");
});
