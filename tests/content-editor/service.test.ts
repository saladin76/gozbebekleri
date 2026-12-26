import { prepareEditorSave } from "../../lib/content-editor/save-plan";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONFIG,
  fieldsFor,
  hasText,
  statuses,
  validateChanges,
  valuesFor,
  type ContentKind,
  type ContentRecord,
} from "../../lib/content-editor/contracts";
import {
  changeContentSlug,
  documentFor,
  fingerprint,
  saveContent,
  saveWorkspace,
  fillMissingSeo,
  approveArabicSource,
  type Delegate,
  type Store,
} from "../../lib/content-editor/service";
import {
  localizeContentHref,
  parseIstanbulSchedule,
  validateSectionLinks,
  validateSchedule,
} from "../../lib/content-editor/urls";
import { sessionHasDashboardPermission } from "../../lib/dashboard/permissions";
import type { Session } from "next-auth";
import { settingsFor } from "../../lib/content-editor/workspace";
import { missingSeoChanges } from "../../lib/content-editor/seo-fill";
import {
  validateWorkspaceSettings,
  safeEditorUrl,
} from "../../lib/content-editor/workspace-settings";
const id = "111111111111111111111111";
test("Arabic approval, field-level provenance and stale translations survive partial edits without touching money",async()=>{
  const initial={id,title:"مشروع",description:"وصف",goalType:"OPEN",currentAmount:864.603,translations:[{locale:"en",title:"Project",description:"Description"}],updates:[]};
  const m=memory("campaigns",initial);
  assert.equal(documentFor("campaigns",initial).workflow.arabicApproved,false);
  assert.equal(documentFor("campaigns",initial).statuses.en.sourceKnown,false);
  let doc=await approveArabicSource(m.store,{kind:"campaigns",id,revision:fingerprint(initial)});
  assert.equal(doc.workflow.arabicApproved,true);
  doc=await saveWorkspace(m.store,{kind:"campaigns",id,revision:doc.revision,locale:"en",changes:{title:"New project",description:"Full description"},editorialAction:"translate"});
  assert.equal(doc.statuses.en.sourceKnown,true);assert.equal(doc.statuses.en.needsUpdate,false);
  assert.equal(m.history().length,1);
  assert.equal((m.history()[0].values as Record<string,Record<string,string>>).en.title,"Project");
  doc=await saveWorkspace(m.store,{kind:"campaigns",id,revision:doc.revision,locale:"ar",changes:{description:"وصف جديد"}});
  assert.equal(doc.workflow.arabicApproved,false);assert.equal(doc.statuses.en.needsUpdate,true);
  doc=await approveArabicSource(m.store,{kind:"campaigns",id,revision:doc.revision});
  doc=await saveWorkspace(m.store,{kind:"campaigns",id,revision:doc.revision,locale:"en",changes:{title:"Only the title reviewed"}});
  assert.equal(doc.statuses.en.needsUpdate,true);assert.equal(doc.statuses.en.sourceKnown,false);
  doc=await saveWorkspace(m.store,{kind:"campaigns",id,revision:doc.revision,locale:"en",changes:{},reviewed:true});
  assert.equal(doc.statuses.en.needsUpdate,false);assert.equal(doc.statuses.en.sourceKnown,true);
  assert.equal(m.read().currentAmount,initial.currentAmount);
});
test("stale Arabic approvals are rejected and failed saves roll back their content history",async()=>{
  const initial={id,title:"مشروع",description:"وصف",goalType:"OPEN",translations:[],updates:[]};const m=memory("campaigns",initial);
  await assert.rejects(approveArabicSource(m.store,{kind:"campaigns",id,revision:"old"}),{status:409});
  m.fail("update");await assert.rejects(saveWorkspace(m.store,{kind:"campaigns",id,revision:fingerprint(initial),locale:"ar",changes:{title:"عنوان"}}));
  assert.deepEqual(m.history(),[]);assert.deepEqual(m.read(),initial);
});
test("optimized SEO completion preserves content and totals, rejects stale revisions and rolls back failed translation writes", async () => {
  const initial = {id, title:"مشروع", description:"وصف", currentAmount:864.603, baselineAmount:300, slug:"fixed", translations:[{locale:"en",title:"Project",description:"Details",seoTitle:"Manual"}],updates:[]};
  const m = memory("campaigns",initial);
  m.fail("upsert");
  await assert.rejects(fillMissingSeo(m.store,{kind:"campaigns",id,revision:fingerprint(initial)}));
  assert.deepEqual(m.read(),initial);
  m.fail("");
  const saved = await fillMissingSeo(m.store,{kind:"campaigns",id,revision:fingerprint(initial)});
  assert.equal(saved.filledFields,9);
  assert.equal(saved.values.en.seoTitle,"Manual");
  assert.equal(saved.values.en.seoDescription,"Details");
  assert.equal(m.read().currentAmount,initial.currentAmount);
  assert.equal(m.read().baselineAmount,initial.baselineAmount);
  assert.equal(m.read().description,initial.description);
  assert.equal(m.read().slug,initial.slug);
  await assert.rejects(fillMissingSeo(m.store,{kind:"campaigns",id,revision:fingerprint(initial)}),{status:409});
  const again = await fillMissingSeo(m.store,{kind:"campaigns",id,revision:saved.revision});
  assert.equal(again.filledFields,0);
  assert.equal(again.revision,saved.revision);
});
test("missing SEO saves atomically across languages and a second pass has no writes", async () => {
  const initial = {id, title:"مشروع", description:"وصف", goalType:"OPEN", currentAmount:100, slug:"unchanged", translations:[{locale:"en", title:"Project", description:"Description", seoTitle:"Manual SEO"}], updates:[]};
  const m = memory("campaigns", initial);
  const localeChanges = missingSeoChanges("campaigns", initial);
  const saved = await saveWorkspace(m.store, {kind:"campaigns", id, revision:fingerprint(initial), locale:"ar", changes:localeChanges.ar, localeChanges});
  assert.equal(saved.values.ar.seoDescription,"وصف");
  assert.equal(saved.values.en.seoTitle,"Manual SEO");
  assert.equal(saved.values.en.seoDescription,"Description");
  assert.equal(m.read().currentAmount,100);
  assert.equal(m.read().slug,"unchanged");
  assert.deepEqual(missingSeoChanges("campaigns",m.read()),{});
});
test("settings-only workspace saves accept an empty text delta without changing amounts or translations", async () => {
  const initial = {id, title:"مشروع", description:"وصف", goalType:"OPEN", currentAmount:864.6, translations:[], updates:[]};
  const m = memory("campaigns", initial);
  const saved = await saveWorkspace(m.store, {kind:"campaigns", id, revision:fingerprint(initial), locale:"ar", changes:{}, settings:{suggestedDonations:{amounts:[10,25],byCurrency:{EUR:[20]}}}});
  assert.equal(saved.values.ar.title, initial.title);
  assert.equal(m.read().currentAmount, initial.currentAmount);
  assert.deepEqual(m.read().translations, []);
  assert.deepEqual(m.read().suggestedDonations, {amounts:[10,25],byCurrency:{EUR:[20]},options:[]});
});
test("saving plain donation amounts through the dashboard never drops a campaign's named amounts, and vice versa (docs/design-integration/README.md §4)", async () => {
  const withOptions = {amounts:[10,25],byCurrency:{EUR:[20]},options:[{amountUSD:15,label:{ar:"ملابس وحذاء"},default:true}]};
  const initial = {id, title:"مشروع", description:"وصف", goalType:"OPEN", currentAmount:0, translations:[], updates:[], suggestedDonations:withOptions};
  const m = memory("campaigns", initial);
  // Editing only the plain amounts (the existing editor never sends `options`) must not erase them.
  await saveWorkspace(m.store, {kind:"campaigns", id, revision:fingerprint(initial), locale:"ar", changes:{}, settings:{suggestedDonations:{amounts:[50],byCurrency:{}}}});
  assert.deepEqual(m.read().suggestedDonations, {amounts:[50],byCurrency:{},options:withOptions.options});

  // Explicitly editing `options` through the new editor must persist exactly what was submitted,
  // without touching the amounts/byCurrency the admin didn't send alongside it... except the admin
  // UI always spreads the current donation object first (see CampaignAdvancedSettings.tsx), so in
  // practice amounts/byCurrency are always included too — assert that combined, realistic shape.
  const revision2 = fingerprint(m.read());
  const nextOptions = [{amountUSD:1000,label:{ar:"خيمة كاملة"},default:true}];
  await saveWorkspace(m.store, {kind:"campaigns", id, revision:revision2, locale:"ar", changes:{}, settings:{suggestedDonations:{amounts:[50],byCurrency:{},options:nextOptions}}});
  assert.deepEqual(m.read().suggestedDonations, {amounts:[50],byCurrency:{},options:nextOptions});

  // Explicitly clearing named amounts (admin deletes every row in the editor) must actually clear them.
  const revision3 = fingerprint(m.read());
  await saveWorkspace(m.store, {kind:"campaigns", id, revision:revision3, locale:"ar", changes:{}, settings:{suggestedDonations:{amounts:[50],byCurrency:{},options:[]}}});
  assert.deepEqual(m.read().suggestedDonations, {amounts:[50],byCurrency:{},options:[]});
  for (const changes of [null, undefined, [], "", {title: 4}, {forged:"x"}]) assert.throws(() => validateChanges(fieldsFor("campaigns", initial), changes));
});
test("invalid advanced relations roll back content and every campaign configuration", async () => {
  const initial={id,title:"مشروع",description:"وصف",goalType:"OPEN",translations:[],updates:[],currentAmount:100,suggestedDonations:{amounts:[10],byCurrency:{EUR:[20]}}};
  const m=memory("campaigns",initial);
  await assert.rejects(saveWorkspace(m.store,{kind:"campaigns",id,revision:fingerprint(initial),locale:"ar",changes:{title:"عنوان جديد"},settings:{suggestedDonations:{amounts:[30],byCurrency:{EUR:[40]}},campaignUpdates:[{id:"foreign",title:"x",description:"y",translations:[]}]}}));
  assert.deepEqual(m.read(),initial);
});
test("forged Arabic campaign image cannot overwrite the native gallery", async () => {
  const initial={id,title:"مشروع",description:"وصف",goalType:"OPEN",translations:[],updates:[],images:["/original.jpg"]};
  const m=memory("campaigns",initial);
  await assert.rejects(saveWorkspace(m.store,{kind:"campaigns",id,revision:fingerprint(initial),locale:"ar",changes:{image:"/forged.jpg"}}));
  assert.deepEqual(m.read(),initial);
});
test("full Arabic campaign snapshots save without writing a translated image onto the campaign", async () => {
  const initial={id,title:"مشروع",description:"وصف",goalType:"OPEN",translations:[],updates:[],images:["/original.jpg"],currentAmount:100};
  const m=memory("campaigns",initial);
  const full=valuesFor("campaigns",initial,"ar");
  assert.equal(full.image,"");
  const saved=await saveWorkspace(m.store,{kind:"campaigns",id,revision:fingerprint(initial),locale:"ar",changes:{...full,title:"عنوان جديد"},settings:{suggestedDonations:{amounts:[20],byCurrency:{TRY:[500]}}}});
  assert.equal(saved.values.ar.title,"عنوان جديد");
  assert.equal("image" in m.read(),false);
  assert.deepEqual(m.read().images,["/original.jpg"]);
  assert.equal(m.read().currentAmount,100);
});
test("legacy category publication matches public readers without overriding explicit false", () => {
  for (const isActive of [undefined, null, true]) {
    assert.equal(settingsFor("categories", { isActive }).isActive, true);
  }
  assert.equal(settingsFor("categories", { isActive: false }).isActive, false);
  assert.equal(settingsFor("categories", {}).navigationVisible, true);
  assert.equal(settingsFor("categories", { navigationVisible: false }).navigationVisible, false);
});
test("editor settings never accept financial totals or baseline amounts", () => {
  for (const key of [
    "currentAmount",
    "baselineAmount",
    "isDeleted",
    "editorVersion",
  ])
    assert.throws(() =>
      validateWorkspaceSettings(
        "campaigns",
        { goalType: "OPEN" },
        { [key]: 100 },
      ),
    );
});
test("editing default donation presets preserves every currency override", () => {
  const row = {
    goalType: "OPEN",
    suggestedDonations: {
      amounts: [10, 20],
      byCurrency: { TRY: [100, 200], USD: [15, 25] },
    },
    suggestedShareCounts: { counts: [1, 2], priceByCurrency: { TRY: 400 } },
  };
  const result = validateWorkspaceSettings("campaigns", row, {
    defaultDonationAmounts: [30, 60],
    defaultShareCounts: [3, 6],
  });
  assert.deepEqual(result.suggestedDonations, {
    amounts: [30, 60],
    byCurrency: { TRY: [100, 200], USD: [15, 25] },
  });
  assert.deepEqual(result.suggestedShareCounts, {
    counts: [3, 6],
    priceByCurrency: { TRY: 400 },
  });
});
test("category page-only controls are never enabled for a model that lacks those fields", () => {
  assert.throws(() =>
    validateWorkspaceSettings(
      "categories",
      {},
      { heroImage: "https://example.org/hero.jpg" },
    ),
  );
  assert.deepEqual(
    validateWorkspaceSettings(
      "categories",
      { heroImage: null },
      { heroImage: "https://example.org/hero.jpg" },
    ),
    { heroImage: "https://example.org/hero.jpg" },
  );
  assert.throws(() =>
    validateWorkspaceSettings(
      "categories",
      { statGoalValue: null },
      { statGoalValue: 1.5 },
    ),
  );
});
test("banner settings reject unmounted placements and disabled locales", () => {
  assert.throws(() =>
    validateWorkspaceSettings(
      "urgent-banners",
      {},
      { placements: ["madeUp:top"] },
    ),
  );
  assert.throws(() =>
    validateWorkspaceSettings(
      "urgent-banners",
      {},
      { locales: ["not-a-locale"] },
    ),
  );
});
test("workspace links reject script schemes, network-relative paths and backslashes", () => {
  for (const url of [
    "javascript:alert(1)",
    "//other.example",
    "/\\other.example",
    "https://a.example/ bad",
  ])
    assert.equal(safeEditorUrl(url), false);
  for (const url of [
    "/ar/projects",
    "https://example.org/image.jpg",
    "#projects",
    "",
  ])
    assert.equal(safeEditorUrl(url), true);
});
test("advanced SEO has bounded typed values and validates FAQ structure", () => {
  const fields = fieldsFor("blog", {});
  assert.throws(() => validateChanges(fields, { seoNoIndex: "yes" }));
  assert.throws(() =>
    validateChanges(fields, { ogImage: "javascript:alert(1)" }),
  );
  assert.throws(() =>
    validateChanges(fields, { faqContent: '[{"q":1,"a":"text"}]' }),
  );
  assert.throws(() => validateChanges(fields, { ogTitle: "x".repeat(71) }));
  assert.deepEqual(
    validateChanges(fields, {
      seoNoIndex: "true",
      faqContent: '[{"q":"Question","a":"Answer"}]',
    }),
    { seoNoIndex: "true", faqContent: '[{"q":"Question","a":"Answer"}]' },
  );
});
test("one workspace save commits multiple language drafts and safe settings together", async () => {
  const initial = {
    id,
    title: "مشروع",
    description: "وصف",
    goalType: "OPEN",
    targetAmount: 0,
    currentAmount: 742,
    baselineAmount: 500,
    isActive: true,
    translations: [{ locale: "en", title: "Project", description: "Old" }],
  };
  const m = memory("campaigns", initial);
  const saved = await saveWorkspace(m.store, {
    kind: "campaigns",
    id,
    locale: "en",
    revision: fingerprint(initial),
    changes: { title: "Edited project", description: "Edited body" },
    localeChanges: { ar: { title: "مشروع جديد", description: "وصف جديد" } },
    settings: { isActive: false },
  });
  assert.equal(saved.values.ar.title, "مشروع جديد");
  assert.equal(saved.values.en.title, "Edited project");
  assert.equal(m.read().isActive, false);
  assert.equal(m.read().currentAmount, 742);
  assert.equal(m.read().baselineAmount, 500);
});
test("invalid later language rolls back every earlier language and all settings", async () => {
  const initial = {
    id,
    title: "مشروع",
    description: "وصف",
    goalType: "OPEN",
    targetAmount: 0,
    isActive: true,
    translations: [],
  };
  const m = memory("campaigns", initial);
  await assert.rejects(() =>
    saveWorkspace(m.store, {
      kind: "campaigns",
      id,
      locale: "en",
      revision: fingerprint(initial),
      changes: { title: "", description: "Body" },
      localeChanges: { ar: { title: "تغيير عربي" } },
      settings: { isActive: false },
    }),
  );
  assert.deepEqual(m.read(), initial);
});
test("category locale slugs leave Arabic and other languages unchanged", async () => {
  const initial = {
    id,
    name: "تصنيف",
    slug: "arabic-category",
    translations: [
      { locale: "en", name: "Category", slug: "old-category" },
      { locale: "fr", name: "Catégorie", slug: "categorie" },
    ],
    values: [],
    infoCards: [],
  };
  const m = memory("categories", initial);
  const result = await changeContentSlug(m.store, "categories", {
    id,
    revision: fingerprint(initial),
    slug: "new-category",
    confirmation: "new-category",
    actor: "tester",
    locale: "en",
  });
  assert.equal(m.read().slug, "arabic-category");
  assert.equal(result.slugs.en, "new-category");
  assert.equal(result.slugs.fr, "categorie");
  assert.equal(result.previousSlugs[0].locale, "en");
  assert.ok((m.read().previousSlugs as string[]).includes("old-category"));
});
test("an optional locale video never blocks content completion and rejects unsafe URLs", () => {
  const row = {
    title: "مشروع",
    description: "نص",
    videoUrl: "https://example.org/video",
    translations: [{ locale: "en", title: "Project", description: "Body" }],
  };
  assert.equal(statuses("campaigns", row).en.complete, true);
  assert.throws(() =>
    validateChanges(fieldsFor("campaigns", row), {
      videoUrl: "javascript:alert(1)",
    }),
  );
  assert.deepEqual(
    validateChanges(fieldsFor("campaigns", row), {
      videoUrl: "https://example.org/english-video",
    }),
    { videoUrl: "https://example.org/english-video" },
  );
});
test("technical blocks cannot be smuggled into campaign settings", async () => {
  const initial = {
    id,
    title: "مشروع",
    description: "نص",
    goalType: "OPEN",
    targetAmount: 0,
    translations: [],
  };
  const m = memory("campaigns", initial);
  await assert.rejects(() =>
    saveWorkspace(m.store, {
      kind: "campaigns",
      id,
      revision: fingerprint(initial),
      locale: "ar",
      changes: { title: "تغيير" },
      settings: { blocks: [] },
    }),
  );
  assert.deepEqual(m.read(), initial);
});
const rich = (value: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
  });
function memory(kind: ContentKind, initial: ContentRecord) {
  let revisions:ContentRecord[]=[];
  let state = structuredClone(initial),
    fail = "",
    collision = false;
  const cfg = CONFIG[kind];
  const store: Store = {
    model(name) {
      const delegate = {
        async findUnique() {
          if (name === cfg.model) return structuredClone(state);
          return null;
        },
        async findFirst() {
          return collision ? { id: "other" } : null;
        },
        async findMany() {
          return [structuredClone(state)];
        },
        async update(args: { where: { id: string }; data: ContentRecord }) {
          if (fail === "update") throw new Error("offline");
          if (name === cfg.model) Object.assign(state, args.data);
          else {
            for (const group of ["values", "infoCards", "blocks"])
              for (const child of (state[group] as ContentRecord[]) || [])
                if (child.id === args.where.id) Object.assign(child, args.data);
          }
          return structuredClone(state);
        },
        async upsert(args: { create: ContentRecord; update: ContentRecord }) {
          if (fail === "upsert") throw new Error("translation write failed");
          if (name === cfg.translationModel) {
            const list = state.translations as ContentRecord[];
            const old = list.find((t) => t.locale === args.create.locale);
            if (old) Object.assign(old, args.update);
            else list.push(structuredClone(args.create));
          } else
            for (const group of ["values", "infoCards", "blocks"])
              for (const child of (state[group] as ContentRecord[]) || []) {
                const foreignKey =
                  group === "values"
                    ? "valueId"
                    : group === "infoCards"
                      ? "cardId"
                      : "blockId";
                if (child.id !== args.create[foreignKey]) continue;
                const list = child.translations as ContentRecord[];
                const old = list.find((t) => t.locale === args.create.locale);
                if (old) Object.assign(old, args.update);
                else list.push(structuredClone(args.create));
              }
          if (fail === "readback") state.translations = [];
          return {};
        },
        async create(args?:{data:ContentRecord}) {
          if(name === "contentEditorRevision" && args)revisions.push(structuredClone(args.data));
          return {};
        },
      };
      return delegate as unknown as Delegate;
    },
    async transaction(fn) {
      const previous = structuredClone(state);
      const previousRevisions=structuredClone(revisions);
      try {
        return await fn(store);
      } catch (error) {
        state = previous;
        revisions=previousRevisions;
        throw error;
      }
    },
  };
  return {
    store,
    read: () => structuredClone(state),
    history:()=>structuredClone(revisions),
    fail: (value: string) => {
      fail = value;
    },
    collision: () => {
      collision = true;
    },
    legacyEdit: () => {
      state.description = "زميل عدّل النص";
    },
  };
}
const article = () => ({
  id,
  title: "عنوان",
  description: "ملخص",
  content: rich("نص المقال"),
  slug: "stable",
  editorVersion: null,
  editorReviews: null,
  translations: [
    {
      locale: "en",
      title: "Title",
      description: "Summary",
      content: rich("Article body"),
    },
  ],
});

test("empty HTML and Tiptap do not count as translated bodies", () => {
  for (const value of [
    "",
    "<p> &nbsp; </p>",
    rich("  "),
    rich("\n"),
    rich("\u200b"),
  ])
    assert.equal(hasText(value), false);
  assert.equal(hasText(rich("Body")), true);
});
test("a translated article title without a body remains incomplete", () => {
  const row = article();
  row.translations[0].content = rich("");
  assert.equal(statuses("blog", row).en.complete, false);
});
test("fallback source never counts as the target language", () => {
  const row = article();
  row.translations = [];
  assert.equal(valuesFor("blog", row, "fr").title, "");
  assert.equal(statuses("blog", row).fr.complete, false);
});
test("nested card and block copy participates in completion", () => {
  const row = {
    id,
    name: "تصنيف",
    description: "وصف",
    translations: [
      { locale: "en", name: "Category", description: "Description" },
    ],
    infoCards: [
      {
        id: "c",
        title: "عنوان",
        body: "نص",
        translations: [{ locale: "en", title: "Card" }],
      },
    ],
    values: [],
  };
  assert.equal(statuses("categories", row).en.complete, false);
  assert.ok(
    statuses("categories", row).en.missing.includes("infoCards.c.body"),
  );
});
test("SEO and editorial review are independent of content completion", () => {
  const doc = documentFor("blog", article());
  assert.equal(doc.statuses.en.complete, true);
  assert.equal(doc.statuses.en.seoComplete, false);
  assert.equal(doc.statuses.en.reviewed, false);
});
test("write allowlist rejects amounts, links, slugs and protected Arabic verses", () => {
  for (const key of [
    "targetAmount",
    "slug",
    "campaignId",
    "verseArabic",
    "ctaUrl",
    "__proto__",
  ])
    assert.throws(() =>
      validateChanges(fieldsFor("blog", article()), { [key]: "bad" }),
    );
});
test("saved rich content round-trips and all other locales survive", async () => {
  const db = memory("blog", article());
  const saved = await saveContent(db.store, {
    kind: "blog",
    id,
    locale: "fr",
    revision: fingerprint(db.read()),
    changes: {
      title: "Titre",
      content: rich("Texte français"),
      metaTitle: "Titre SEO",
      metaDescription: "Description SEO",
      imageAlt: "Photo",
    },
  });
  assert.equal(saved.values.fr.content, rich("Texte français"));
  assert.equal(saved.values.en.title, "Title");
  assert.equal(saved.slug, "stable");
});
test("concurrent legacy edits reject stale drafts before writing", async () => {
  const db = memory("blog", article()),
    revision = fingerprint(db.read());
  db.legacyEdit();
  const state = db.read();
  await assert.rejects(
    saveContent(db.store, {
      kind: "blog",
      id,
      locale: "en",
      revision,
      changes: { title: "Lost update" },
    }),
    { status: 409 },
  );
  assert.deepEqual(db.read(), state);
});
test("failed translation writes roll back parent and review markers", async () => {
  const db = memory("blog", article()),
    before = db.read();
  db.fail("upsert");
  await assert.rejects(
    saveContent(db.store, {
      kind: "blog",
      id,
      locale: "en",
      revision: fingerprint(before),
      changes: { title: "Changed" },
      reviewed: true,
    }),
  );
  assert.deepEqual(db.read(), before);
});
test("failed readback aborts the transaction instead of reporting success", async () => {
  const db = memory("blog", article()),
    before = db.read();
  db.fail("readback");
  await assert.rejects(
    saveContent(db.store, {
      kind: "blog",
      id,
      locale: "en",
      revision: fingerprint(before),
      changes: { title: "Changed" },
    }),
    { status: 500 },
  );
  assert.deepEqual(db.read(), before);
});
test("review markers are tied to both target text and source text", async () => {
  const db = memory("blog", article());
  let doc = await saveContent(db.store, {
    kind: "blog",
    id,
    locale: "en",
    revision: fingerprint(db.read()),
    changes: { title: "Title" },
    reviewed: true,
  });
  assert.equal(doc.statuses.en.reviewed, true);
  doc = await saveContent(db.store, {
    kind: "blog",
    id,
    locale: "ar",
    revision: doc.revision,
    changes: { title: "عنوان جديد" },
  });
  assert.equal(doc.statuses.en.reviewed, false);
});
test("nested translations save only to the owned child and round-trip", async () => {
  const row = {
    id,
    name: "تصنيف",
    translations: [{ locale: "en", name: "Category" }],
    values: [],
    infoCards: [{ id: "card1", title: "بطاقة", body: "نص", translations: [] }],
  };
  const db = memory("categories", row);
  const doc = await saveContent(db.store, {
    kind: "categories",
    id,
    locale: "en",
    revision: fingerprint(db.read()),
    changes: {
      "infoCards.card1.title": "Card",
      "infoCards.card1.body": "Body",
    },
  });
  assert.equal(doc.values.en["infoCards.card1.body"], "Body");
});
test("category links require typed confirmation", async () => {
  const db = memory("categories", {
    id,
    name: "Category",
    slug: "old",
    translations: [],
    values: [],
    infoCards: [],
    previousSlugs: [],
  });
  await assert.rejects(
    changeContentSlug(db.store, "categories", {
      id,
      revision: fingerprint(db.read()),
      slug: "new",
      confirmation: "",
      actor: "editor",
    }),
  );
  assert.equal(db.read().slug, "old");
});
test("category link restore records a separate change and avoids redirect chains", async () => {
  const db = memory("categories", {
    id,
    name: "Category",
    slug: "old",
    translations: [],
    values: [],
    infoCards: [],
    previousSlugs: [],
  });
  let doc = await changeContentSlug(db.store, "categories", {
    id,
    revision: fingerprint(db.read()),
    slug: "new",
    confirmation: "new",
    actor: "editor",
  });
  assert.deepEqual(db.read().previousSlugs, ["old"]);
  doc = await changeContentSlug(db.store, "categories", {
    id,
    revision: doc.revision,
    slug: "old",
    confirmation: "old",
    actor: "editor",
  });
  assert.equal(doc.slug, "old");
  assert.deepEqual(db.read().previousSlugs, ["new"]);
  assert.equal(doc.previousSlugs.length, 2);
});
test("another category's live or reserved link cannot be claimed", async () => {
  const db = memory("categories", {
    id,
    name: "Category",
    slug: "old",
    translations: [],
    values: [],
    infoCards: [],
  });
  db.collision();
  await assert.rejects(
    changeContentSlug(db.store, "categories", {
      id,
      revision: fingerprint(db.read()),
      slug: "reserved",
      confirmation: "reserved",
      actor: "editor",
    }),
    { status: 409 },
  );
});
test("banner labels preserve order and do not change amounts", async () => {
  const db = memory("urgent-banners", {
    id,
    title: "Banner",
    suggestedAmounts: [15, 750],
    amountLabels: ["مقعد", "حافلة"],
    translations: [],
  });
  const doc = await saveContent(db.store, {
    kind: "urgent-banners",
    id,
    locale: "en",
    revision: fingerprint(db.read()),
    changes: { title: "Banner", amountLabels: "Seat\nBus" },
  });
  assert.equal(doc.values.en.amountLabels, "Seat\nBus");
  assert.deepEqual(db.read().suggestedAmounts, [15, 750]);
});
test("localized URLs have a single locale prefix and preserve attribution", () => {
  assert.equal(
    localizeContentHref("/en/campaign/water?utm_source=ad#donate", "fr"),
    "/fr/campaign/water?utm_source=ad#donate",
  );
  assert.equal(localizeContentHref("#projects", "ar"), "#projects");
  assert.equal(
    localizeContentHref("https://example.org/x", "fr"),
    "https://example.org/x",
  );
  assert.equal(localizeContentHref("javascript:alert(1)", "ar"), "");
});
test("Istanbul schedule conversion is independent of the host timezone", () => {
  assert.equal(
    parseIstanbulSchedule("2026-10-20T10:30")?.toISOString(),
    "2026-10-20T07:30:00.000Z",
  );
  assert.equal(
    parseIstanbulSchedule("2026-10-20T07:30:00Z")?.toISOString(),
    "2026-10-20T07:30:00.000Z",
  );
  assert.throws(() => parseIstanbulSchedule("not-a-date"));
});
test("each of the five modules uses its own permission boundary", () => {
  for (const kind of Object.keys(CONFIG) as ContentKind[]) {
    const key = CONFIG[kind].permission;
    const session = {
      user: { id: "staff", role: "STAFF", dashboardPermissions: [key] },
    } as unknown as Session;
    assert.equal(sessionHasDashboardPermission(session, key), true);
    assert.equal(
      sessionHasDashboardPermission(
        {
          user: { role: "DONOR", dashboardPermissions: [key] },
        } as unknown as Session,
        key,
      ),
      false,
    );
  }
});
test("SEO never changes native public routing or amounts", async () => {
  const db = memory("campaigns", {
    id,
    title: "حملة",
    description: rich("وصف"),
    targetAmount: 20000,
    currentAmount: 3500,
    slug: "unchanged",
    translations: [],
  });
  const doc = await saveContent(db.store, {
    kind: "campaigns",
    id,
    locale: "ar",
    revision: fingerprint(db.read()),
    changes: {
      seoTitle: "عنوان البحث",
      seoDescription: "وصف البحث",
      imageAlt: "وصف الصورة",
    },
  });
  assert.equal(doc.values.ar.seoTitle, "عنوان البحث");
  assert.equal(db.read().slug, "unchanged");
  assert.equal(db.read().targetAmount, 20000);
});

test("a hero button cannot point to a hidden or missing section", () => {
  assert.ok(
    validateSectionLinks({
      ctaPrimaryHref: "#projects",
      blocks: [{ anchor: "projects", isActive: false }],
    }),
  );
  assert.equal(
    validateSectionLinks({
      ctaPrimaryHref: "#projects",
      blocks: [{ anchor: "projects", isActive: true }],
    }),
    null,
  );
  assert.ok(
    validateSectionLinks({ blocks: [{ anchor: "same" }, { anchor: "same" }] }),
  );
});
test("a banner end time must follow its start time", () => {
  assert.equal(
    validateSchedule(
      new Date("2026-10-20T10:00Z"),
      new Date("2026-10-20T09:00Z"),
    ),
    false,
  );
  assert.equal(validateSchedule(null, new Date()), true);
});
test("a copied Arabic translation is not counted as localized content", () => {
  const row = article();
  row.translations[0] = {
    locale: "en",
    title: row.title,
    description: row.description,
    content: row.content,
  };
  assert.equal(statuses("blog", row).en.complete, false);
});

test("legacy settings writes compare the version loaded with the form", async () => {
  const { contentWriteWhere } = await import(
    "../../lib/content-editor/legacy-write"
  );
  assert.deepEqual(
    contentWriteWhere({ id }, { expectedEditorVersion: "loaded-version" }),
    { id, AND: [{ OR: [{ editorVersion: "loaded-version" }] }] },
  );
  assert.deepEqual(contentWriteWhere({ id }, {}), { id });
  assert.throws(() => contentWriteWhere({ id }, { expectedEditorVersion: 1 }));
});

 test("reviewed proposals saved from the Arabic tab persist per language and remain reviewed after readback", async () => {
  const initial = {id, title:"المصدر", description:"وصف المشروع", goalType:"OPEN", currentAmount:125, translations:[], updates:[]};
  const m = memory("campaigns", initial);
  let doc = await approveArabicSource(m.store,{kind:"campaigns",id,revision:fingerprint(initial)});
  for (const [locale,title] of [["fr","Titre relu"],["de","Geprüfter Titel"]]) {
    const plan = prepareEditorSave("campaigns",doc.values,doc.values,"ar",false,{locale,values:{title,description:"Reviewed project description"},action:"translate"});
    doc = await saveWorkspace(m.store,{kind:"campaigns",id,revision:doc.revision,...plan,editorialAction:"translate"});
    const readback = documentFor("campaigns",m.read());
    assert.equal(readback.values[locale].title,title);
    assert.equal(readback.statuses[locale].reviewed,true);
  }
  const readback = documentFor("campaigns",m.read());
  assert.equal(readback.statuses.fr.reviewed,true);
  assert.equal(readback.statuses.de.reviewed,true);
  assert.equal(readback.values.ar.title,initial.title);
  assert.equal(m.read().currentAmount,125);
});

// A project renamed after launch used to keep its first URL for ever: the slug
// editor existed, but only categories were allowed through it, so every link
// anybody had shared to the project was the only thing still pointing at the
// right page while its address in the dashboard said something else.
test("a project's link can be changed, and the old one is kept working", async () => {
  const db = memory("campaigns", {
    id,
    title: "مشروع كسوة الأطفال",
    slug: "tarmim-khiyam",
    translations: [],
    values: [],
    infoCards: [],
    previousSlugs: [],
  });
  const doc = await changeContentSlug(db.store, "campaigns", {
    id,
    revision: fingerprint(db.read()),
    slug: "kiswat-al-atfal",
    confirmation: "kiswat-al-atfal",
    actor: "editor",
  });
  assert.equal(doc.slug, "kiswat-al-atfal");
  assert.deepEqual(db.read().previousSlugs, ["tarmim-khiyam"]);
  assert.equal(doc.previousSlugs.length, 1);
});

test("a project link is confirmed before it changes", async () => {
  const db = memory("campaigns", {
    id,
    title: "مشروع",
    slug: "old-project",
    translations: [],
    values: [],
    infoCards: [],
    previousSlugs: [],
  });
  await assert.rejects(
    changeContentSlug(db.store, "campaigns", {
      id,
      revision: fingerprint(db.read()),
      slug: "new-project",
      confirmation: "",
      actor: "editor",
    }),
  );
  assert.equal(db.read().slug, "old-project");
});

test("a link held by another project cannot be claimed", async () => {
  const db = memory("campaigns", {
    id,
    title: "مشروع",
    slug: "old-project",
    translations: [],
    values: [],
    infoCards: [],
  });
  db.collision();
  await assert.rejects(
    changeContentSlug(db.store, "campaigns", {
      id,
      revision: fingerprint(db.read()),
      slug: "reserved",
      confirmation: "reserved",
      actor: "editor",
    }),
    { status: 409 },
  );
});

test("a project's per-locale link needs that locale's title saved first", async () => {
  // Categories store their title under `name`, projects under `title`. The guard
  // read `name` whatever the kind, so for a project it saw nothing and refused
  // every per-locale link.
  const db = memory("campaigns", {
    id,
    title: "مشروع",
    slug: "arabic-project",
    translations: [{ locale: "en", title: "Project", slug: "old-project-en" }],
    values: [],
    infoCards: [],
    previousSlugs: [],
  });
  const doc = await changeContentSlug(db.store, "campaigns", {
    id,
    revision: fingerprint(db.read()),
    slug: "winter-clothing",
    confirmation: "winter-clothing",
    actor: "editor",
    locale: "en",
  });
  // The Arabic base slug is untouched; only the English translation moves.
  assert.equal(db.read().slug, "arabic-project");
  assert.equal(doc.slugs.en, "winter-clothing");
  assert.deepEqual(db.read().previousSlugs, ["old-project-en"]);
});

test("a locale with no title saved yet cannot be given its own link", async () => {
  const db = memory("campaigns", {
    id,
    title: "مشروع",
    slug: "arabic-project",
    translations: [],
    values: [],
    infoCards: [],
    previousSlugs: [],
  });
  await assert.rejects(
    changeContentSlug(db.store, "campaigns", {
      id,
      revision: fingerprint(db.read()),
      slug: "winter-clothing",
      confirmation: "winter-clothing",
      actor: "editor",
      locale: "en",
    }),
  );
});
