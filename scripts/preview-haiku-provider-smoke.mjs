import handler from "../api/rosie-ai.js";
import { assessHaikuMeter } from "../api/_lib/rosieMeter.js";

if (process.env.VERCEL_ENV !== "preview") {
  console.error("HAIKU_PREVIEW_SMOKE blocked: preview only");
  process.exit(2);
}
if (!process.env.VENICE_API_KEY?.trim()) {
  console.error("HAIKU_PREVIEW_SMOKE blocked: provider config unavailable");
  process.exit(2);
}
process.env.HAIKU_PRIVATE_SMOKE_DIAGNOSTICS = "1";
const checks = [
  ["kite", "rosie", "A red kite above a frozen pond", [/\bkite\b/i, /\b(ice|frozen|freeze\w*|pond)\b/i]],
  ["roof", "rosie", "Rain on a tin roof", [/\b(rain\w*|drops|drip\w*)\b/i, /\b(roof|tin)\b/i]],
  ["barn", "teddy", "Snow falls on a red barn", [/\b(snow\w*|white|drift\w*|flake\w*)\b/i, /\b(barn|red planks)\b/i]],
];
async function run(repeat) { return Promise.all(checks.map(async ([caseId, pet, topic, themes], i) => {
  const start = Date.now();
  const res = {
    code: 0,
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(payload) { this.payload = payload; },
  };
  try {
    await handler({method:"POST", headers:{"x-forwarded-for":"preview-haiku-smoke-" + i},
      body:{feature:"haiku",pet,topic,mood:"zen",variation:i+repeat*3}}, res);
    const result = res.payload ?? {};
    const linesValid = Array.isArray(result.lines) && result.lines.length === 3;
    const verified = linesValid && assessHaikuMeter(result.lines).verified;
    const topical = linesValid && themes.every(pattern => pattern.test(result.lines.join(" ")));
    const counts = verified ? assessHaikuMeter(result.lines).counts : null;
    const safe = new Set(["invalid_metre","invalid_poem","invalid_json","empty_response","truncated_response","provider_error","provider_rate_limit","timeout","ai_unavailable","too_many_requests"]);
    const reason = safe.has(result.error) ? result.error : null;
    const ok = res.code === 200 && verified && topical && result.metre === "verified";
    console.log("HAIKU_PREVIEW_SMOKE " + JSON.stringify({repeat, caseId, pet, status:res.code, ok, verified, topical, counts, reason, revised:result.revised === true, elapsedMs:Date.now()-start}));
    return ok;
  } catch {
    console.log("HAIKU_PREVIEW_SMOKE " + JSON.stringify({repeat,caseId,pet,ok:false,reason:"handler_exception",elapsedMs:Date.now()-start}));
    return false;
  }
})); }
const first = await run(0);
if (!first.every(Boolean)) process.exitCode = 1;
else if (!(await run(1)).every(Boolean)) process.exitCode = 1;
