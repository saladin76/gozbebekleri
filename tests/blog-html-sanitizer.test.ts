import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sanitizeEditorHtml as clean } from "../lib/sanitize-html";

test("active content never survives", () => {
  for (const bad of [
    `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `<a href="javascript:alert(1)">x</a>`,
    `<a href="java&#10;script:alert(1)">x</a>`, `<a href="&#106;avascript:alert(1)">x</a>`,
    `<iframe src="javascript:alert(1)"></iframe>`, `<iframe src="data:text/html,<script>alert(1)</script>"></iframe>`,
    `<iframe srcdoc="<script>alert(1)</script>"></iframe>`, `<svg><script>alert(1)</script></svg>`, `<svg onload=alert(1)>`,
    `<style>*{background:url(javascript:alert(1))}</style>`, `<p style="x:expression(alert(1))">t</p>`,
    `<scr<script>ipt>alert(1)</scr</script>ipt>`, `<math><mtext><img src=x onerror=alert(1)></mtext></math>`,
    `<form action="javascript:alert(1)"><button formaction="javascript:alert(1)">x</button></form>`,
  ]) {
    const out = clean(bad);
    assert.doesNotMatch(out, /<script|<style|<svg|<form|\son\w+=|srcdoc|style=|(href|src)="?\s*(javascript|data:text)/i, `${bad} → ${out}`);
  }
});

test("what the editor writes is kept", () => {
  const html = `<h2 dir="rtl">عنوان</h2><p class="a">نص <strong>مهم</strong> <a href="https://x.org" target="_blank" rel="noopener">رابط</a></p><img src="/a.jpg" alt="ص" /><iframe src="https://www.youtube.com/embed/1" allowfullscreen=""></iframe>`;
  const out = clean(html);
  for (const part of ["<h2 dir=\"rtl\">عنوان</h2>", "<strong>مهم</strong>", "href=\"https://x.org\"", "target=\"_blank\"", "src=\"/a.jpg\"", "youtube.com/embed/1"]) assert.ok(out.includes(part), part);
});

test("the sanitizer does not depend on jsdom, which Vercel cannot load", () => {
  assert.doesNotMatch(fs.readFileSync("lib/sanitize-html.ts", "utf8"), /from "(isomorphic-dompurify|jsdom|dompurify)"/);
});

test("scheduled marketing syncs do not write text into a user id column", () => {
  for (const c of ["marketing-platform-sync", "marketing-meta-sync"])
    assert.doesNotMatch(fs.readFileSync(`app/api/cron/${c}/route.ts`, "utf8"), /triggeredBy: "/);
});
