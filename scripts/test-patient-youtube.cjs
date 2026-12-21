// Offline regression for YouTube error 153. No player network requests or real patient data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const { renderToStaticMarkup } = require("react-dom/server");

const source = fs.readFileSync(path.join(__dirname, "../components/PatientYouTube.tsx"), "utf8");
const { code } = transformSync(source, { loader: "tsx", format: "cjs", jsx: "automatic" });
const origin = "https://app.fisiofitteam.com";
let mountedOrigin = null;
let mount;
const hooks = {
  useState: () => [mountedOrigin, value => { mountedOrigin = value; }],
  useEffect: effect => { mount = effect; },
};
const component = { exports: {} };
new Function("require", "module", "window", code)(
  name => name === "react" ? hooks : require(name),
  component,
  { location: { origin, href: origin + "/paciente/synthetic/sesion?private=1" } },
);
const render = (videoId = "M7lc1UVf-VE") =>
  renderToStaticMarkup(component.exports.PatientYouTube({ videoId, title: "Nadadores de hombro" }));

const initial = render();
assert.doesNotMatch(initial, /<iframe/);
assert.match(initial, /https:\/\/www\.youtube\.com\/watch\?v=M7lc1UVf-VE/);
mount();
const html = render();
assert.match(html, /referrerpolicy="strict-origin-when-cross-origin"/i);
assert.match(html, /allowfullscreen/i);
assert.match(html, /title="Nadadores de hombro"/);
assert.match(html, /Abrir en YouTube/);
assert.doesNotMatch(html, /synthetic|private|paciente/);
const url = new URL(html.match(/<iframe[^>]+src="([^"]+)"/)[1].replace(/&amp;/g, "&"));
assert.equal(url.origin, "https://www.youtube.com");
assert.equal(url.pathname, "/embed/M7lc1UVf-VE");
assert.equal(url.searchParams.get("origin"), origin);
assert.equal(url.searchParams.get("playsinline"), "1");
assert.equal(render("invalid?id=x"), "");
console.log("PASS patient YouTube: origin only, referrer policy, inline playback and fallback.");
