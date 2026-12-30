// Prueba de integración local. Requiere Chrome, ffmpeg y ffprobe.
// node tests/organic-montage.cjs
const { buildSync } = require("esbuild");
const { execFileSync, spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { mkdtempSync, rmSync, readFileSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const assert = require("node:assert/strict");
const dir = mkdtempSync(join(tmpdir(), "montage-"));
const chromePath = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const controls = [
  ["body", "red", 2.5, 550, 44100, 60],
  ["A", "green", 1, 330, 48000, 30],
  ["B", "blue", 1.5, 880, 48000, 24],
];
const file = name => join(dir, name + ".mp4");
const exec = (...args) => execFileSync("ffmpeg", ["-v","error", ...args]);
async function browserTest() {
  const { makeMontages } = await import("./lib/organic-montage.ts");
  const clip = async id => new File([await (await fetch("/"+id)).blob()], id+".mp4", {type:"video/mp4"});
  const [body, a, b] = await Promise.all(["body","A","B"].map(clip));
  const signal = new AbortController().signal;
  const files = await makeMontages(body, [a,b,a,b,a], signal, () => {});
  for (const [i, f] of files.entries()) {
    if (f.name !== "Trial-" + "ABCDE"[i] + ".mp4") throw Error("Nombre de versión incorrecto");
    await fetch("/output" + i, {method:"POST",body:f});
  }
  await fetch("/done", {method:"POST"});
}
async function run() {
  for (const [name,color,seconds,tone,rate,fps] of controls) {
    exec("-f","lavfi","-i","color="+color+":s=360x640:r="+fps+":d="+seconds,
      "-f","lavfi","-i","sine=frequency="+tone+":sample_rate="+rate+":duration="+seconds,
      "-c:v","libx264","-c:a","aac","-ac",name==="body"?"1":"2",file(name));
  }
  const js = buildSync({
    stdin:{contents:"("+browserTest.toString()+")().catch(e=>fetch('/error',{method:'POST',body:String(e.stack)}))", resolveDir:process.cwd()},
    bundle:true, platform:"browser", write:false, target:"chrome130",
  }).outputFiles[0].contents;
  let browser, timer, server;
  try {
    await new Promise((resolve,reject) => {
      timer = setTimeout(()=>reject(new Error("Se agotó el tiempo de montaje")),90000);
      server = createServer(async (req,res)=>{
        if(req.url==="/") return res.end("<!doctype html><script src='/test.js'></script>");
        if(req.url==="/test.js") {res.setHeader("Content-Type","text/javascript"); return res.end(js);}
        if(["/A","/B","/body"].includes(req.url)) return res.end(readFileSync(file(req.url.slice(1))));
        if(req.method!=="POST"){res.writeHead(404); return res.end();}
        const chunks = [];
        for await(const chunk of req) chunks.push(chunk);
        const data = Buffer.concat(chunks);
        res.end("OK");
        if(req.url==="/error") reject(new Error(data.toString()));
        if(/^\/output[0-4]$/.test(req.url)) writeFileSync(file(req.url.slice(1)),data);
        if(req.url==="/done") resolve();
      });
      server.listen(0,"127.0.0.1",()=>{
        browser = spawn(chromePath,["--headless","--disable-background-networking","--no-first-run",
          "--disable-sync","--user-data-dir="+join(dir,"test-profile"),"http://127.0.0.1:"+server.address().port+"/"],{stdio:"ignore"});
        browser.once("error",reject);
        browser.once("exit",()=>reject(new Error("Chrome se cerró antes de tiempo")));
      });
    });
    for(const i of [0,1,2,3,4]){
      const source = (i % 2) + 1;
      const f = file("output"+i);
      const streams = JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-of","json",f])).streams;
      const video = streams.find(s=>s.codec_type==="video"), audio = streams.find(s=>s.codec_type==="audio");
      const cut = controls[source][2], expectedDuration = cut + controls[0][2];
      assert.equal(video.codec_name,"h264");
      assert.equal(audio.codec_name,"aac");
      assert.equal(video.width,1080);
      assert.equal(video.height,1920);
      assert.equal(Number(video.nb_frames),expectedDuration * 30);
      assert(Math.abs(video.duration - audio.duration)<.09);
      for(const [t,hue,tone] of [[.25,source,controls[source][3]],[cut+.25,0,550]]){
        const rgb = exec("-ss",String(t),"-i",f,"-frames:v","1","-vf","scale=1:1","-pix_fmt","rgb24","-f","rawvideo","-");
        assert(rgb[hue]>75 && rgb[hue]===Math.max(...rgb));
        const wave = exec("-ss",String(t),"-i",f,"-t","0.5","-ac","1","-ar","48000","-f","s16le","-");
        let zeroes = 0;
        for(let j=2;j<wave.length;j+=2) if(wave.readInt16LE(j-2)*wave.readInt16LE(j)<0) zeroes++;
        assert(Math.abs(zeroes-tone)<30,"Audio incorrecto en el segundo "+t+" de "+i+" ("+zeroes+")");
      }
      console.log("OK",i,video.width,video.height,video.duration,audio.duration);
    }
  } finally {
    clearTimeout(timer);
    server?.close();
    if(browser?.pid && browser.exitCode===null){
      await new Promise(resolve=>{browser.once("exit",resolve); browser.kill()});
    }
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}));
