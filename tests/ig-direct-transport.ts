import assert from "node:assert/strict";
import {
  createDirectContainer,
  readDirectPublished,
  readContainer,
  publishContainer,
} from "../lib/trial-publish";

// node --import tsx tests/ig-direct-transport.ts
// Datos ficticios y Graph simulado. No leer .env ni conectar a Meta.
async function test() {
  const account = "17841400000000001";
  const media = "18000000000000001";
  const token = "fake-access-token";
  const username = "fisiofitcross";
  const image = "https://media.example.test/photo.jpg";
  const video = "https://media.example.test/video.mp4?signature=private";
  const signed = "https://media.example.test/api/organic-media?id=2&gate=secret";
  const reel = { kind: "reel" as const, caption: "Prueba 🏋️", urls: [video], coverUrl: image, ai: true };
  const story = { ...reel, kind: "story" as const, coverUrl: "", ai: false };
  const urls = Array.from({ length: 10 }, (_, i) => signed + "&index=" + i);
  const album = { ...reel, kind: "carousel" as const, coverUrl: "", urls };
  const postUrl = "https://www.instagram.com/p/Abc_123/";
  const publication = {
    id: media,
    username,
    owner: { id: account },
    media_product_type: "FEED",
    media_type: "IMAGE",
    timestamp: "2026-12-30T12:00:00+0100",
    permalink: postUrl + "?igsh=abc",
  };
  const published = "2026-12-30T11:00:00.000Z";
  const posts: Record<string, unknown>[] = [];
  const sends: Record<string, unknown>[] = [];
  const requests: { url: URL; init?: RequestInit }[] = [];
  let user = username,
    usage = 0,
    failAt = -1,
    duplicateAt = -1;
  let response: Record<string, unknown> = publication;
  const container = (n: number) => "175000000000" + String(n).padStart(5, "0");
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    requests.push({ url, init });
    const route = url.pathname.replace(/^\/v27\.0\//, "");
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body));
      if (route === account + "/media") {
        const n = posts.push(body);
        if (n === failAt) throw new Error(token + video);
        if (n === duplicateAt) return Response.json({ id: container(n - 1) });
        // El segundo hijo responde antes que el primero.
        if (body.image_url === urls[0]) await new Promise((resolve) => setTimeout(resolve, 2));
        return Response.json({ id: container(n) });
      }
      if (route === account + "/media_publish") {
        sends.push(body);
        return Response.json({ id: media });
      }
    }
    if (route === account) return Response.json({ id: account, username: user });
    if (route === account + "/content_publishing_limit")
      return Response.json({ data: [{ quota_usage: usage, config: { quota_total: 100 } }] });
    if (route === media) return Response.json(response);
    if (route.startsWith("175")) return Response.json({ id: route, status_code: "FINISHED" });
    throw new Error("Petición imprevista");
  };
  process.env.META_IG_USER_ID = account;
  process.env.META_GRAPH_VERSION = "v27.0";
  process.env.META_ACCESS_TOKEN = token;

  for (const draft of [
    { ...reel, urls: [] },
    { ...reel, urls: [video, video] },
    { ...reel, urls: [image] },
    { ...reel, coverUrl: video },
    { ...reel, caption: "x".repeat(2201) },
    { ...album, urls: [image] },
    { ...album, urls: [...urls, image] },
    { ...album, urls: [image, image] },
    { ...album, urls: [image, video] },
    { ...album, urls: [...urls.slice(0, 9), "http://example.test/a.jpg"] },
    { ...album, urls: [image, "https://media.example.test/file.png"] },
    { ...story, coverUrl: image },
    { ...story, urls: [signed] },
    { ...story, storyVideo: false },
  ])
    await assert.rejects(createDirectContainer(draft));
  await assert.rejects(readDirectPublished("../media", "reel"), /ID/);
  assert.equal(requests.length, 0);
  user = "other";
  await assert.rejects(createDirectContainer(reel), /fisiofitcross/);
  user = username;
  usage = 100;
  await assert.rejects(createDirectContainer(album), /límite/);
  assert.equal(posts.length, 0);
  usage = 0;
  assert.equal(await createDirectContainer(reel), container(1));
  assert.deepEqual(posts.pop(), {
    media_type: "REELS",
    video_url: video,
    cover_url: image,
    caption: reel.caption,
    is_ai_generated: true,
    share_to_feed: true,
  });
  await createDirectContainer({ ...reel, coverUrl: "" });
  assert.ok(!("cover_url" in posts[0]));
  posts.length = 0;
  await createDirectContainer({ ...story, kind: "image", urls: [image] });
  assert.deepEqual(posts.pop(), { image_url: image, caption: reel.caption, is_ai_generated: false });
  await createDirectContainer(story);
  assert.deepEqual(posts.pop(), { media_type: "STORIES", video_url: video, is_ai_generated: false });
  await createDirectContainer({ ...story, urls: [image] });
  assert.deepEqual(posts.pop(), { media_type: "STORIES", image_url: image, is_ai_generated: false });
  for (const storyVideo of [true, false]) {
    await createDirectContainer({ ...story, urls: [signed], storyVideo, ai: true });
    assert.deepEqual(posts.pop(), {
      media_type: "STORIES",
      [storyVideo ? "video_url" : "image_url"]: signed,
      is_ai_generated: true,
    });
  }

  failAt = 2;
  await assert.rejects(
    createDirectContainer(album),
    (e: Error) => /Meta/.test(e.message) && !e.message.includes(token) && !e.message.includes(video),
  );
  assert.ok(posts.every((p) => p.is_carousel_item === true));
  failAt = -1;
  for (duplicateAt of [2, 11]) {
    posts.length = 0;
    await assert.rejects(createDirectContainer(album), /Meta/);
  }
  duplicateAt = -1;
  posts.length = 0;
  const id = await createDirectContainer(album);
  assert.equal(id, container(11));
  assert.deepEqual(
    posts.slice(0, -1),
    urls.map((image_url) => ({ image_url, is_carousel_item: true })),
  );
  assert.deepEqual(posts[10], {
    media_type: "CAROUSEL",
    caption: reel.caption,
    is_ai_generated: true,
    children: urls.map((_, i) => container(i + 1)),
  });
  assert.equal(sends.length, 0);
  assert.equal((await readContainer(id)).status, "FINISHED");
  assert.equal(await publishContainer(id), media);
  await assert.rejects(publishContainer(id), /Ya se solicitó/);
  assert.deepEqual(sends, [{ creation_id: id }]);

  assert.deepEqual(await readDirectPublished(media, "image"), { published, permalink: postUrl });
  response = { ...publication, media_type: "CAROUSEL_ALBUM" };
  assert.deepEqual(await readDirectPublished(media, "carousel"), { published, permalink: postUrl });
  response = {
    ...publication,
    media_type: "VIDEO",
    media_product_type: "REELS",
    permalink: "https://instagram.com/reel/abcd_123/",
  };
  assert.deepEqual(await readDirectPublished(media, "reel"), { published, permalink: response.permalink });
  response.permalink = null;
  assert.deepEqual(await readDirectPublished(media, "reel"), { published, permalink: "" });
  response = {
    ...publication,
    media_product_type: "STORY",
    permalink: "https://instagram.com/stories/fisiofitcross/30000000000001/",
  };
  assert.deepEqual(await readDirectPublished(media, "story"), { published, permalink: response.permalink });
  response = { ...response, media_type: "VIDEO", permalink: undefined };
  assert.deepEqual(await readDirectPublished(media, "story"), { published, permalink: "" });
  response.permalink = "https://instagram.com/stories/other/30000000000001/";
  await assert.rejects(readDirectPublished(media, "story"));
  for (const wrong of [
    { id: container(2) },
    { owner: { id: container(2) } },
    { username: "other" },
    { media_type: "VIDEO" },
    { media_product_type: "AD" },
    { timestamp: "bad" },
    { permalink: "https://other.example.test/p/Abc_123/" },
    { permalink: "https://instagram.com/other/p/Abc_123/" },
    { permalink: "https://instagram.com/reel/Abc_123/" },
  ]) {
    response = { ...publication, ...wrong };
    await assert.rejects(readDirectPublished(media, "image"));
  }
  for (const { url, init } of requests) {
    assert.equal(url.origin, "https://graph.facebook.com");
    assert.ok(!url.href.includes(token));
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + token);
  }
  console.log("Instagram directo: transporte y lectura verificados con Graph simulado.");
}
void test();
