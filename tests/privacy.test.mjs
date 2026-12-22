import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("analytics omits private query, referrer, unknown routes and event properties", () => {
  const hits = [];
  const window = {
    gtag: (...a) => hits.push(a),
    location: { origin: "https://test.invalid", pathname: "/contact", search: "?name=private" },
  };
  const document = { readyState: "complete", addEventListener() {}, referrer: "private" };
  runInNewContext(source("public/papipu-analytics.js"), { window, document });
  window.PapipuAnalytics.trackShareClick({rank:"bronze",email:"private"});
  window.PapipuAnalytics.trackSaveImageClick({rank:"private"});
  window.location.pathname = "/private";
  window.PapipuAnalytics.trackPageView();
  assert.equal(hits.length,3);
  assert.equal(hits[0][2].page_location,"https://test.invalid/contact");
  assert.equal(hits[0][2].page_referrer,"");
  assert.equal(hits[1][2].rank,"bronze");
  assert.equal(hits[2][1],"save_image_click");
  assert.equal(JSON.stringify(hits).includes("private"),false);
});

function compile(path, dependencies, context) {
  const { outputText } = ts.transpileModule(source(path), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { ...context, exports, require: id => {
    if (!Object.hasOwn(dependencies,id)) throw new Error("Unexpected import");
    return dependencies[id];
  } });
  return exports;
}

test("preview never delivers inquiries and page markup uses POST without JS", async () => {
  const api = compile("src/app/api/contact/route.ts", {
    "next/server":{ NextResponse:Response }, "node:net":{}, "node:crypto":{},
  }, { process: {env: { VERCEL_ENV:"preview" }} });
  const res = await api.POST(new Request("https://test.invalid/api/contact", {method:"POST"}));
  assert.equal(res.status,503);
  const form=source("src/components/contact-hub/contact-form.tsx");
  assert.match(form, /<form [^>]*method="post" action="\/api\/contact"/);
  assert.match(form, /<fieldset disabled=\{disabled\}>/);
  assert.match(form, /const disabled = !ready \|\| preview \|\| pending/);
});

test("shares a confirmed number and only the public link, with a separate preview label", async () => {
  let shared = null;
  const navigator = {share: data => { shared = data; }};
  const mod = compile("src/lib/button/share.ts", {
    "@/lib/site":{SITE_URL:"https://papipubutton.com"}, "./counter":{format: n => n},
  }, { navigator, window:{} });
  const result = await mod.sharePush("776",true,false,"normal");
  assert.equal(result,"shared");
  assert.equal(shared.url,"https://papipubutton.com/");
  assert.match(shared.text,/世界で776回目/);
  assert.doesNotMatch(shared.text,/プレビュー/);
  assert.match(mod.invitation("777",false,true).text,/Preview.*#777/);
  navigator.share=undefined;
  navigator.clipboard={writeText: text => { shared = text; }};
  assert.equal(await mod.sharePush("801",false,false,"normal"),"copied");
  assert.match(shared,/#801.*\n.*\nhttps:\/\/papipubutton.com\//);
});
