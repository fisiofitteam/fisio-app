import assert from "node:assert/strict";
import {
  createTrialContainer,
  publishContainer,
  publishingCheck,
  readContainer,
  readPublished,
} from "../lib/trial-publish";

// node --import tsx tests/trial-publish.ts
// Datos ficticios. El doble de Graph se instala antes de cualquier operación.
async function test() {
  const account = "17841400000000001";
  const container = "17000000000000001";
  const uncertain = "17000000000000002";
  const missingId = "17000000000000003";
  const media = "18000000000000001";
  const token = "test-token-never-return";
  const draft = {
    videoUrl: "https://media.example.test/reel.mp4?signature=private",
    coverUrl: "https://media.example.test/cover.jpg",
    caption: "Prueba de animación 🔵",
    ai: true,
  };
  const permalink = "https://www.instagram.com/reel/Abc_123/";
  const publication = {
    id: media,
    username: "fisiofitcross",
    owner: { id: account },
    media_product_type: "REELS",
    permalink: permalink + "?igsh=abc",
    timestamp: "2026-12-29T04:20:30+0000",
  };
  const posts: { path: string; body: Record<string, unknown> }[] = [];
  const requests: { url: URL; init?: RequestInit }[] = [];
  let username = "FisIoFitCross",
    status = "IN_PROGRESS",
    permission = true,
    usage = 0;
  let quota = 9,
    failCreate = false,
    response = { ...publication };
  const json = (body: unknown) => Response.json(body);
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    requests.push({ url, init });
    const path = url.pathname.replace(/^\/v24\.0\//, "");
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      posts.push({ path, body });
      if (path === account + "/media")
        return failCreate ? json({ error: { message: token } }) : json({ id: container });
      if (path === account + "/media_publish") {
        if (body.creation_id === uncertain) throw new Error(token + draft.videoUrl);
        if (body.creation_id === missingId) return json({ success: true });
        return json({ id: media });
      }
    }
    if (path === account) return json({ id: account, username });
    if (path === account + "/content_publishing_limit") {
      if (!permission) return Response.json({ error: { message: token } }, { status: 403 });
      return json({ data: [{ quota_usage: usage, config: { quota_total: quota } }] });
    }
    if ([container, uncertain, missingId].includes(path))
      return json({ id: path, status_code: status, status: token });
    if (path === media) return json(response);
    throw new Error("Petición imprevista");
  };

  process.env.META_IG_USER_ID = account;
  process.env.META_GRAPH_VERSION = "v24.0";
  delete process.env.META_ACCESS_TOKEN;
  assert.equal((await publishingCheck()).ok, false);
  process.env.META_ACCESS_TOKEN = token;
  process.env.META_GRAPH_VERSION = "../v27.0";
  assert.equal((await publishingCheck()).ok, false);
  process.env.META_GRAPH_VERSION = "v24.0";
  for (const videoUrl of [
    "http://media.example.test/a",
    "https://u:pass@example.test",
    "https://127.0.0.1/a",
    "",
    "ftp://example.test/",
  ]) {
    await assert.rejects(createTrialContainer({ ...draft, videoUrl }), /HTTPS/);
  }
  await assert.rejects(createTrialContainer({ ...draft, coverUrl: "http://example.test/" }), /HTTPS/);
  await assert.rejects(createTrialContainer({ ...draft, caption: "x".repeat(2201) }), /texto/);
  await assert.rejects(readContainer("../media"), /ID/);
  await assert.rejects(publishContainer("abc"), /ID/);
  await assert.rejects(readPublished("bad"), /ID/);
  assert.equal(requests.length, 0);

  username = "cuenta_ajena";
  const unauthorized = await publishingCheck();
  assert.equal(unauthorized.ok, false);
  assert.equal(unauthorized.account, "");
  await assert.rejects(createTrialContainer(draft), /fisiofitcross/);
  status = "FINISHED";
  await assert.rejects(publishContainer(container), /fisiofitcross/);
  username = "fisiofitcross";
  permission = false;
  const denied = await publishingCheck();
  assert.equal(denied.ok, false);
  assert.doesNotMatch(denied.message, /test-token/);
  await assert.rejects(createTrialContainer(draft), /permisos/);
  await assert.rejects(publishContainer(container), /permisos/);
  permission = true;
  usage = quota;
  assert.equal((await publishingCheck()).ok, false);
  await assert.rejects(createTrialContainer(draft), /límite/);
  await assert.rejects(publishContainer(container), /límite/);
  usage = 0;
  quota = -1;
  assert.equal((await publishingCheck()).ok, false);
  quota = 9;
  const check = await publishingCheck();
  assert.equal(check.ok, true);
  assert.equal(check.account, "fisiofitcross");
  assert.equal(posts.length, 0);
  assert.equal(await createTrialContainer(draft), container);
  assert.deepEqual(posts[0], {
    path: account + "/media",
    body: {
      media_type: "REELS",
      trial_params: { graduation_strategy: "MANUAL" },
      share_to_feed: false,
      caption: draft.caption,
      is_ai_generated: true,
      video_url: draft.videoUrl,
      cover_url: draft.coverUrl,
    },
  });
  await createTrialContainer({ ...draft, ai: false, coverUrl: "" });
  assert.equal(posts[1].body.is_ai_generated, false);
  assert.equal("cover_url" in posts[1].body, false);
  failCreate = true;
  await assert.rejects(createTrialContainer(draft), /preparación/);
  assert.equal(posts.length, 3);
  assert.ok(posts.every((p) => JSON.stringify(p.body.trial_params) === '{"graduation_strategy":"MANUAL"}'));
  for (status of ["IN_PROGRESS", "ERROR", "EXPIRED", "PUBLISHED"]) {
    const info = await readContainer(container);
    assert.equal(info.status, status);
    assert.doesNotMatch(info.message, /test-token/);
    await assert.rejects(publishContainer(container));
  }
  status = "UNKNOWN";
  await assert.rejects(readContainer(container));
  await assert.rejects(publishContainer(container));
  assert.equal(posts.length, 3);
  status = "FINISHED";
  const results = await Promise.allSettled([publishContainer(container), publishContainer(container)]);
  assert.deepEqual(
    results.filter((r) => r.status === "fulfilled"),
    [{ status: "fulfilled", value: media }],
  );
  assert.equal(posts.length, 4);
  assert.deepEqual(posts[3], { path: account + "/media_publish", body: { creation_id: container } });
  for (const id of [uncertain, missingId]) {
    const before: number = posts.length;
    await assert.rejects(publishContainer(id), (e: Error) => {
      assert.match(e.message, /sin volver a publicarlo/);
      assert.doesNotMatch(e.message, /test-token|signature/);
      return true;
    });
    await assert.rejects(publishContainer(id), /Ya se solicitó/);
    assert.equal(posts.length, before + 1);
  }
  assert.deepEqual(await readPublished(media), { permalink, published: "2026-12-29T04:20:30.000Z" });
  for (const change of [
    { id: container },
    { username: "otra_cuenta" },
    { owner: { id: media } },
    { media_product_type: "FEED" },
    { timestamp: "bad" },
    { permalink: "https://instagram.com.example.test/reel/12345/" },
  ]) {
    response = { ...publication, ...change };
    await assert.rejects(readPublished(media), /confirmar/);
  }
  for (const { url, init } of requests) {
    assert.equal(url.origin, "https://graph.facebook.com");
    assert.ok(url.pathname.startsWith("/v24.0/"));
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + token);
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    assert.equal(url.href.includes(token), false);
    assert.equal(String(init?.body).includes(token), false);
    assert.equal(url.href.includes("signature"), false);
  }
  console.log("Trial publish OK. Graph simulado, sin publicaciones reales.");
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
