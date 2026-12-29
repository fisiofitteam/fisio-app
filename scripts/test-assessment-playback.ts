// No external traffic or patient data. Run with node --import tsx scripts/test-assessment-playback.ts
import assert from "node:assert/strict";
import { ASSESSMENT_RANGE_BYTES, PLAYBACK_RANGE_BYTES, serveAssessmentMedia } from "../lib/assessment-media";

const url = new URL("https://fake.private.blob.vercel-storage.com/assessments/video.mp4");
const total = 90 * 1024 * 1024;
const original = globalThis.fetch;
const calls: string[] = [];
const serve = (range: string, signal?: AbortSignal, kind: "assessment" | "recording" = "assessment") =>
  serveAssessmentMedia(new Request("https://example.test/video", { headers: { Range: range }, signal }),
    url, "fixture", false, false, '"abc"', kind);
function partial(start: number, end: number) {
  return new Response(new ReadableStream(), { status: 206, headers: {
    "content-range": `bytes ${start}-${end}/${total}`, "content-type":"video/mp4",
  } });
}
async function run() {
  globalThis.fetch = async (_, options) => {
    const header = new Headers(options?.headers).get("range")!;
    calls.push(header);
    const [start, end] = header.slice(6).split("-").map(Number);
    return partial(start, Math.min(end, total - 1));
  };
  for (const [kind, size] of [["assessment",ASSESSMENT_RANGE_BYTES],["recording",PLAYBACK_RANGE_BYTES]] as const) {
    calls.length = 0;
    for(let start = 0; start < total; start += size) {
      const r = await serve("bytes=" + start + "-", undefined, kind);
      assert.equal(r.status,206);
      assert.equal(r.headers.get("content-range"), `bytes ${start}-${Math.min(start+size,total)-1}/${total}`);
      assert.equal(r.headers.get("cache-control"), "private, no-store");
      await r.body!.cancel();
    }
    assert.equal(calls.length, kind === "assessment" ? 3 : 23);
  }
  const probe = await serve("bytes=0-1");
  assert.equal(calls.at(-1), "bytes=0-1");
  await probe.body!.cancel();

  globalThis.fetch=async()=>partial(0,PLAYBACK_RANGE_BYTES-1);
  const shorter=await serve("bytes=0-");
  assert.equal(shorter.headers.get("content-length"),String(PLAYBACK_RANGE_BYTES));
  assert.equal(shorter.headers.get("content-range"),"bytes 0-"+(PLAYBACK_RANGE_BYTES-1)+"/"+total);
  await shorter.body!.cancel();
  for(const failure of [null, 503, 502]) {
    let count = 0;
    globalThis.fetch = async input => {
      if (++count === 1) {
        if (failure === null) throw new TypeError("transient connection failure");
        return new Response(null, {status:failure});
      }
      assert.equal(new URL(String(input)).searchParams.get("cache"),"0");
      return new Response("OK", {status:206,headers:{"content-range":"bytes 0-1/2"}});
    };
    assert.equal(await (await serve("bytes=0-1")).text(),"OK");
    assert.equal(count,2);
  }
  for(const [code, expected] of [[404,1],[403,1],[429,1],[503,2]]) {
    let count=0;
    globalThis.fetch=async()=>{ count++;return new Response(null,{status:code}); };
    const r=await serve("bytes=0-1");
    assert.equal(count,expected);
    assert.ok(!r.ok);
  }
  let tries=0;
  const abort=new AbortController();
  globalThis.fetch=async (_,options)=>{
    tries++;
    abort.abort();
    options!.signal!.throwIfAborted();
    throw Error("not aborted");
  };
  assert.equal((await serve("bytes=0-1",abort.signal)).status,499);
  assert.equal(tries,1);

  globalThis.fetch=async (_,options)=>{
    if(new Headers(options?.headers).get("range")==="bytes=-5") {
      return new Response("final",{status:206,headers:{"content-range":`bytes ${total-5}-${total-1}/${total}`}});
    }
    return new Response(new ReadableStream(),{status:200,headers:{"content-length":String(total)}});
  };
  assert.equal(await (await serve("bytes="+(total-5)+"-")).text(),"final");
  console.log("PASS assessment playback: 90 MiB in 3 ranges vs 23, small probes, retry bounds, cancellation, tail metadata");
}
run().catch(e=>{ console.error(e); process.exitCode=1; }).finally(()=>{ globalThis.fetch=original; });
