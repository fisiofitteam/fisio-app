import assert from "node:assert/strict";
import { test } from "node:test";
import { fingerprint, type Piece } from "../lib/instagram-direct";
import { collectChecks, prepareCheck, recordSchema } from "../lib/zapp-board";

const owner = "test-owner";
const now = new Date("2027-01-01T10:00:00Z");
const due = new Date("2027-01-04T10:00:00Z");
const media = "12345678901234";
const ruleUrl = "https://zapp.skalex.pro/business/ig-automations/test_123";
const input = {
  id: "ig-test",
  title: "Pieza de prueba",
  caption: "Comenta GUÍA y te envío el PDF.",
  due,
  publication: "Programada",
  pieceUrl: "/prueba",
  source: "v1",
};
const resource = { name: "Prueba", keyword: "guia", url: "https://example.org/guia" };
const saved = {
  owner,
  item: input.id,
  signature: prepareCheck(input, [resource])!.signature,
  revision: 3,
  state: "verified",
  ruleUrl,
  ruleName: "Prueba",
  note: "Revisada",
  checkedAt: now,
};

test("El reto RECUPERA tiene una ventana de inscripción según la hora de Madrid", () => {
  const signup = {
    ...input,
    caption: "Comenta RECUPERA y te paso el enlace para apuntarte al reto gratuito.",
  };
  for (const [iso, active] of [
    ["2026-12-28T22:59:59Z", false],
    ["2026-12-28T23:00:00Z", true],
    ["2027-01-14T22:59:59Z", true],
    ["2027-01-14T23:00:00Z", false],
  ] as const) {
    const item = prepareCheck({ ...signup, due: new Date(iso) }, [])!;
    assert.equal(item.kind, active ? "signup" : "review", iso);
    assert.equal(item.resourceUrl, active ? "https://app.fisiofitteam.com/reto-recupera/registro" : "", iso);
    assert.equal(item.state, "pending");
  }
  assert.equal(
    prepareCheck({ ...signup, caption: "Escribe RECUPERA si quieres hablar del reto." }, [])!.resourceUrl,
    "",
  );
  assert.equal(prepareCheck({ ...signup, explicit: "OTRA" }, [])!.resourceUrl, "");
});

test("Una verificación solo se conserva para la misma huella y mantiene la revisión al cambiar", () => {
  const same = prepareCheck(input, [resource], saved)!;
  assert.equal(same.state, "verified");
  assert.equal(same.ruleUrl, ruleUrl);
  assert.equal(same.checkedAt, now.toISOString());
  for (const changed of [
    { ...input, source: "v2" },
    { ...input, caption: input.caption + " ¡Gracias!" },
    { ...input, due: new Date(+due + 60000) },
    { ...input, title: "Otra pieza" },
    { ...input, explicit: "OTRA" },
  ]) {
    const item = prepareCheck(changed, [resource], saved)!;
    assert.notEqual(item.signature, saved.signature);
    assert.equal(item.state, "pending");
    assert.equal(item.revision, saved.revision);
    assert.deepEqual([item.ruleUrl, item.ruleName, item.note, item.checkedAt], ["", "", "", ""]);
    assert.match(item.reason, /cambi[oó]/iu);
  }
  assert.equal(
    prepareCheck(input, [{ ...resource, url: "https://example.org/otra" }], saved)!.state,
    "pending",
  );
});

test("No se elige un recurso ambiguo ni se propagan enlaces de procedencia dudosa", () => {
  assert.equal(prepareCheck({ ...input, caption: "Sígueme para más." }, [resource]), null);
  const conflict = prepareCheck({ ...input, explicit: "OTRA" }, [resource])!;
  assert.equal(conflict.kind, "review");
  assert.equal(conflict.resourceUrl, "");
  const duplicate = prepareCheck(input, [
    resource,
    { ...resource, keyword: "GUÍA", url: "https://example.org/otra" },
  ])!;
  assert.equal(duplicate.resourceUrl, "");
  assert.match(duplicate.reason, /varios recursos/iu);
  for (const url of [
    "http://example.org",
    "https://example.org/?token=test",
    "https://test@example.org",
    "https://127.0.0.1/",
    "https://demo.local",
    "javascript:void(0)",
  ]) {
    assert.equal(prepareCheck(input, [{ ...resource, url }])!.resourceUrl, "", url);
  }
  const link = "https://www.instagram.com/reel/prueba_1/";
  const valid = prepareCheck({ ...input, media, link: link + "?ref=test" }, [resource])!;
  assert.equal(valid.instagramUrl, link);
  assert.equal(valid.mediaId, media);
  assert.equal(valid.resourceUrl, resource.url);
  const bad = prepareCheck(
    { ...input, media: "123", link: "https://instagram.com.example.org/reel/prueba_1/" },
    [],
  )!;
  assert.deepEqual([bad.instagramUrl, bad.mediaId], ["", ""]);
});

test("Las acciones exigen datos según el estado y la URL exacta de una regla de Zapp", () => {
  const record = {
    id: input.id,
    revision: 0,
    signature: saved.signature,
    state: "verified",
    ruleUrl,
    ruleName: "Prueba",
    note: "",
  };
  const accepts = (fields: Record<string, unknown>) =>
    recordSchema.safeParse({ ...record, ...fields }).success;
  assert.ok(accepts({}));
  assert.ok(accepts({ state: "pending", ruleUrl: "", ruleName: "" }));
  assert.ok(accepts({ state: "draft", ruleUrl: "" }));
  assert.ok(accepts({ state: "review", note: "Falta el recurso" }));
  for (const change of [
    { ruleUrl: "" },
    { ruleName: " " },
    { state: "review", note: " " },
    { state: "draft", ruleName: "" },
    { revision: -1 },
    { signature: "x" },
    { owner: "otro" },
    { id: "../x" },
    { ruleUrl: ruleUrl + "?ref=test" },
    { ruleUrl: ruleUrl.replace("https:", "http:") },
    { ruleUrl: ruleUrl.replace(".pro/", ".pro.example.org/") },
    { ruleUrl: "https://zapp.skalex.pro/" },
  ])
    assert.equal(accepts(change), false, JSON.stringify(change));
});

test("La bandeja filtra aprobaciones, excluye envíos inválidos y deduplica por media entre canales", async () => {
  const piece: Piece = {
    id: "ab",
    title: "Prueba",
    format: "reel",
    week: { startDate: due },
    dayOfWeek: 1,
    igMediaId: null,
    assignedCaseId: null,
    consentSigned: false,
    status: "recorded",
    finalFileUrl: null,
    caption: "Texto anterior",
    dmKeyword: "HEREDADA",
  };
  const scheduled = { ...piece, id: "scheduled" };
  const files = ["00000000-0000-4000-8000-000000000000.mp4"];
  const payload = {
    files,
    caption: input.caption,
    snapshot: fingerprint(scheduled),
    cover: "",
    ai: false,
    rights: true,
  };
  const post = {
    id: "posted",
    pieceId: "posted",
    owner,
    approvedAt: now,
    due,
    kind: "reel",
    phase: "posted",
    mediaId: media,
    payload: JSON.stringify(payload),
  };
  const scheduledPost = { ...post, id: "scheduled", pieceId: scheduled.id, phase: "queued", mediaId: null };
  const cut = {
    name: "A",
    due: "2027-01-02T10:00:00Z",
    phase: "posted",
    media: "22345678901234",
    video: "video",
  };
  const experiment = {
    caption: input.caption,
    keyword: "OTRA",
    goal: "leads",
    cuts: [
      cut,
      { ...cut, name: "B", phase: "queued", media: null },
      { ...cut, name: "C", phase: "uncertain", media: null },
      { ...cut, name: "D", media },
      { ...cut, name: "E", due: "2025-01-01T00:00:00Z", media: "32345678901234" },
    ],
  };
  const trial = {
    id: "versions",
    pieceId: piece.id,
    shareAt: due,
    title: piece.title,
    status: "active",
    payload: JSON.stringify(experiment),
  };
  const pilot = {
    trialId: "pilot",
    trialVersion: 4,
    phase: "approved",
    due,
    caption: "Comenta AYUDA y te escribo",
    video: "video",
  };
  const reel = { id: pilot.trialId, version: 4, payload: JSON.stringify({ hook: "Gancho" }), code: "X" };
  // Las consultas se interceptan íntegramente. Solo se devuelven filas sintéticas.
  const table = (rows: unknown[], expected: Record<string, unknown> = {}) => ({
    async findMany({ where }: { where: Record<string, unknown> }) {
      for (const [key, value] of Object.entries(expected)) assert.deepEqual(where[key], value, key);
      return rows;
    },
  });
  const approved = { approvedBy: owner, approvedAt: { not: null } };
  const db = {
    instagramPost: table(
      [
        post,
        scheduledPost,
        { ...post, id: "private", pieceId: "private", mediaId: "42345678901234" },
        { ...scheduledPost, id: "no-rights", payload: JSON.stringify({ ...payload, rights: false }) },
        {
          ...scheduledPost,
          id: "outdated",
          payload: JSON.stringify({ ...payload, snapshot: "0".repeat(64) }),
        },
        { ...scheduledPost, id: "no-cta", payload: JSON.stringify({ ...payload, caption: "Sígueme" }) },
        { ...post, id: "bad", payload: "{" },
      ],
      {
        owner,
        approvedAt: { not: null },
        kind: { not: "story" },
        phase: { in: ["queued", "preparing", "processing", "sending", "posted"] },
      },
    ),
    organicTrial: table(
      [trial, { ...trial, id: "paused", payload: JSON.stringify({ ...experiment, issue: "Pausa" }) }],
      { ...approved, status: { in: ["active", "review", "shared"] } },
    ),
    trialJob: table(
      [
        pilot,
        { ...pilot, trialId: "stale", trialVersion: 3 },
        { ...pilot, trialId: "duplicate", phase: "posted", media },
        { ...pilot, trialId: "unlinked", phase: "posted", media: "52345678901234" },
      ],
      { ...approved, phase: { in: ["approved", "creating", "processing", "sending", "posted"] } },
    ),
    trialReel: table([
      reel,
      { ...reel, id: "stale" },
      { ...reel, id: "duplicate", mediaId: media },
      { ...reel, id: "unlinked", mediaId: null },
    ]),
    contentPiece: table([
      piece,
      scheduled,
      { ...piece, id: "posted", igMediaId: media },
      { ...piece, id: "private", assignedCaseId: "case", igMediaId: "42345678901234" },
    ]),
    leadMagnet: table([resource], { active: true, keyword: { not: null } }),
    instagramCommentCheck: table([], { owner }),
  };
  const items = await collectChecks(owner, now, db as unknown as Parameters<typeof collectChecks>[2]);
  assert.deepEqual(
    items.map((i) => i.id),
    ["ab-versions-A", "ab-versions-B", "ig-posted", "ig-scheduled", "pilot-pilot"],
  );
  assert.deepEqual(
    items.slice(0, 2).map((i) => [i.version, i.kind]),
    [
      ["A", "review"],
      ["B", "review"],
    ],
  );
  assert.equal(items[2].mediaId, media);
  assert.equal(items[3].keyword, "GUÍA");
  assert.equal(items[4].kind, "conversation");
  assert.equal(items[4].title, "Gancho");
});
import { ownPosts } from "../lib/zapp-feed";
test("Instagram exige autor, fecha, cuenta y publicación propia. No incluye historias ni publicaciones previas", () => {
  const row = {
    username: "fisiofitcross",
    owner: { id: owner },
    media_product_type: "REELS",
    id: media,
    permalink: "https://www.instagram.com/reel/abcdef/?ref=tracking",
    caption: " Comenta AYUDA y te escribo. ",
    timestamp: now.toISOString(),
  };
  const result = ownPosts(
    [
      row,
      { ...row, media_product_type: "STORY" },
      { ...row, username: "otro" },
      { ...row, owner: { id: "otro" } },
      { ...row, timestamp: "2026-12-29T11:00:00Z" },
      { ...row, permalink: "https://www.instagram.com/otro/reel/abcdef/" },
      { ...row, timestamp: "2030-01-03T11:00:00Z" },
    ],
    owner,
    now,
  );
  assert.deepEqual(result, [
    {
      media,
      link: "https://www.instagram.com/reel/abcdef/",
      due: now,
      caption: "Comenta AYUDA y te escribo.",
    },
  ]);
});
test("AYUDA abre conversación con el setter sin entregar el enlace de registro", () => {
  for (const [date, caption, ask] of [
    ["2027-01-17", "Comenta AYUDA si quieres hablar de lo que te preocupa antes de empezar.", "te preocupa"],
    ["2027-01-19", "Comenta AYUDA y cuéntanos cómo es tu semana.", "ir al box"],
  ]) {
    const item = prepareCheck({ ...input, due: new Date(date + "T09:00:00Z"), caption }, [])!;
    assert.equal(item.kind, "conversation");
    assert.equal(item.keyword, "AYUDA");
    assert.equal(item.resourceUrl, "");
    assert.ok(item.dm.includes(ask));
  }
});
