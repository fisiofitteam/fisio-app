// node --import tsx tests/organic-insights.ts
import assert from "node:assert/strict";
import { readOrganicInsights } from "../lib/organic-insights";

async function test() {
  const account = "17840000000000001",
    media = "17890000000000002";
  process.env.META_ACCESS_TOKEN = "test-token";
  process.env.META_IG_USER_ID = account;
  process.env.META_GRAPH_VERSION = "v24.0";
  const permalink = "https://www.instagram.com/reel/Ab-CD_12/";
  const reel = {
    id: media,
    owner: { id: account },
    username: "test_account",
    media_product_type: "REELS",
    comments_count: 7,
    permalink: permalink + "?igsh=test",
  };
  const page1 = {
    data: [
      { text: "¡Recupera! 🙏", from: { id: "123" } },
      { text: "RECUPERACIÓN", from: { id: "456" } },
      { text: "RECUPERA", from: { id: account } },
      { text: "RECUPERA", from: { id: "786", username: reel.username } },
      { text: "Recupera", from: { id: "778" }, parent_id: "99" },
    ],
    paging: { next: "https://untrusted.example/next", cursors: { after: "X+3/=" } },
  };
  const page2 = {
    data: [
      { text: "recupera", from: { id: "123" } },
      { text: "Hola, RECUPERA por favor", from: { id: "789" } },
    ],
  };
  let pages: unknown[] = [page1, page2];
  let info: unknown = reel,
    own = true,
    fail = false,
    rejectFollows = true;
  let core: unknown[] = [
    { name: "reach", values: [{ value: 1000 }] },
    { name: "views", total_value: { value: 1100 } },
    { name: "saved", values: [{ value: 2 }] },
    { name: "shares", total_value: { value: 0 } },
  ];
  const requests: URL[] = [];
  let unsafe = false;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    requests.push(url);
    if (
      url.origin !== "https://graph.facebook.com" ||
      init?.redirect !== "error" ||
      init.cache !== "no-store" ||
      url.searchParams.has("access_token") ||
      new Headers(init.headers).get("authorization") !== "Bearer test-token"
    )
      unsafe = true;
    const denied = () => Response.json({ error: { message: "test-token" } }, { status: 403 });
    if (fail) return denied();
    if (url.pathname === "/v24.0/" + media) return Response.json(info);
    if (url.pathname === "/v24.0/" + account + "/media") return Response.json({ data: own ? [reel] : [] });
    if (url.pathname === "/v24.0/" + media + "/insights") {
      const field = url.searchParams.get("metric");
      if (field === "follows")
        return rejectFollows
          ? denied()
          : Response.json({ data: [{ name: "follows", values: [{ value: 0 }] }] });
      if (field === "reach,views,shares,saved") return Response.json({ data: core });
    }
    if (url.pathname === "/v24.0/" + media + "/comments") {
      const page = pages.shift();
      return page ? Response.json(page) : denied();
    }
    unsafe = true;
    return denied();
  };

  const read = () => readOrganicInsights(media, " RECUPERA ");
  const result = await read();
  assert.deepEqual(result, {
    reach: 1000,
    views: 1100,
    saves: 2,
    shares: 0,
    follows: null,
    comments: 7,
    leads: 2,
    permalink,
  });
  assert.equal(requests.filter((u) => u.searchParams.get("after") === "X+3/=").length, 1);
  assert.equal(pages.length, 0);
  rejectFollows = false;
  for (const partial of [
    [],
    [page1],
    [page1, page1],
    [{ data: [] }],
    [{ data: [{}] }],
    [{ data: [{ text: "RECUPERA" }] }],
    [{ data: page1.data, paging: { next: "https://untrusted.example/next" } }],
  ]) {
    pages = [...partial];
    assert.deepEqual(await read(), { ...result, follows: 0, leads: null });
  }
  info = { ...reel, comments_count: 0 };
  pages = [{ data: [] }];
  assert.equal((await read()).leads, 0);
  const calls = requests.length;
  assert.equal((await readOrganicInsights(media, "")).leads, null);
  assert.equal(requests.length, calls + 3);
  assert.equal((await readOrganicInsights(media, ".*")).leads, null);
  info = { ...reel, comments_count: undefined, permalink: "https://untrusted.example/reel/abcde/" };
  core = [
    { name: "views", period: "day", values: [{ value: 12 }] },
    { name: "reach", total_value: { value: "1000" } },
    { name: "saved", values: [{ value: -1 }] },
  ];
  assert.deepEqual(await read(), {
    reach: null,
    views: null,
    saves: null,
    shares: null,
    follows: 0,
    comments: null,
    leads: null,
    permalink: null,
  });
  info = { ...reel, owner: undefined };
  assert.equal((await read()).permalink, permalink);
  own = false;
  await assert.rejects(read(), /cuenta conectada/);
  info = { ...reel, owner: { id: "123" } };
  await assert.rejects(read(), /cuenta conectada/);
  info = { ...reel, media_product_type: "FEED" };
  await assert.rejects(read(), /verificar el reel/);
  fail = true;
  await assert.rejects(read(), { message: "No se pudo consultar Instagram." });
  const start = requests.length;
  await assert.rejects(readOrganicInsights("../me", "RECUPERA"), /ID de reel/);
  process.env.META_GRAPH_VERSION = "../v24.0";
  await assert.rejects(read(), /configuración/);
  assert.equal(requests.length, start);
  assert.equal(unsafe, false);
  console.log("Trial orgánico · métricas y comentarios de Instagram simulados OK");
}

test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
