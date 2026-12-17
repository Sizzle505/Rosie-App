import { makeHaikuRepairPrompt, makeHaikuScenePrompt, makeRosiePrompt } from "./rosiePrompts.js";

const ENDPOINT = "https://api.venice.ai/api/v1/chat/completions";
const MODEL = "olafangensan-glm-4.7-flash-heretic";
// Use the pronunciation dictionary, never a count of written vowel groups.
import { assessHaikuMeter, lineSyllableAssessment } from "./rosieMeter.js";

export function estimateSyllables(line) {
  return lineSyllableAssessment(line, 5).count;
}
export const meterAssessment = assessHaikuMeter;

export class RosieAIError extends Error {
  constructor(code) { super(code); this.code = code; }
}

function parseJson(raw) {
  if (typeof raw !== "string" || !raw.trim()) throw new RosieAIError("empty_response");
  const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const a = text.indexOf("{");
  const b = text.lastIndexOf("}");
  if (a === -1 || b <= a) throw new RosieAIError("invalid_json");
  try { return JSON.parse(text.slice(a, b + 1)); }
  catch { throw new RosieAIError("invalid_json"); }
}

export function validateHaikuContent(value) {
  if (!value || !Array.isArray(value.lines) || value.lines.length !== 3) throw new RosieAIError("invalid_poem");
  const lines = value.lines.map(value => typeof value === "string" ? value.trim() : "");
  if (lines.some(line => line.length < 3 || line.length > 70 || /[\r\n<>]/.test(line))) throw new RosieAIError("invalid_poem");
  return lines;
}

// Repair one coherent draft, preserving every already-verified line.
function repairWithLineOptions(output, draft, topic) {
  if (!draft) return null;
  const direct = output?.lineOptions;
  const slots = output?.lineSlots;
  if ((!Array.isArray(direct) || direct.length !== 3) &&
      (!Array.isArray(slots) || slots.length !== 3) && !output?.alts && !output?.parts && !output?.phrases) return null;
  const lines = draft.lines.slice();
  const anchors = recognizableWords(topic);
  for (let i = 0; i < 3; i++) {
    const row = draft.meter.rows[i];
    if (row.matches && row.confident) continue;
    const key = `L${i + 1}`;
    const candidates = output?.alts?.[key] ?? direct?.[i];
    const options = Array.isArray(candidates) ? candidates.slice(0, 10).flatMap(value => optionalLineVersions(value, anchors)) : [];
    options.sort((a,b)=>anchorCount(b, anchors) - anchorCount(a, anchors));
    for (const line of options) {
      if (line.length < 3 || line.length > 70 || /[\r\n<>]/.test(line)) continue;
      const assessment = lineSyllableAssessment(line, row.target);
      if (assessment.matches && assessment.confident) { lines[i] = line; break; }
    }
    if (lines[i] === draft.lines[i]) {
      const paired = output?.phrases ? [output.phrases[key + 'A'], output.phrases[key + 'B']] : null;
      const assembled = assembleMetricalLine(paired ?? output?.parts?.[key] ?? slots?.[i], row.target, anchors);
      if (assembled) lines[i] = assembled;
    }
  }
  return {lines};
}

// Interchangeable phrases are written for this specific line and subject by
// the provider. Never splice across different lines or poems. Search the
// small authored space before publishing an independently checked result.
function optionalLineVersions(value, anchors) {
  if (typeof value !== "string" || value.length > 125 || /[\r\n<>]/.test(value)) return [];
  const line = value.trim();
  if (!/[\[\]]/.test(line)) return [line];
  const parts = line.split(/(\[[^\[\]]{1,38}\])/g);
  const optional = parts.filter((_, i) => i % 2 === 1);
  if (optional.length === 0 || optional.length > 3 ||
      parts.some((text,i)=>i % 2 === 0 && /[\[\]]/.test(text))) return [];
  let variants = [""];
  for (const [i,part] of parts.entries()) {
    if (i % 2 === 0) {
      variants = variants.map(text => text + part);
    } else {
      const term = part.slice(1,-1).trim();
      if (!term || !/^[a-z'’ -]+$/i.test(term)) return [];
      variants = variants.flatMap(text => anchorCount(term, anchors) ? [text + term] : [text + term, text]);
    }
  }
  return variants.map(text=>text.replace(/\s+/g," ").replace(/\s+([,.?!;:])/g,"$1").trim());
}

function assembleMetricalLine(spec, target, anchors) {
  if (!Array.isArray(spec) || spec.length < 2 || spec.length > 4) return null;
  const slots = spec.map((choices) => {
    if (!Array.isArray(choices) || !choices.length || choices.length > 4) return null;
    return choices.flatMap((value) => {
      if (typeof value !== "string") return [];
      const phrase = value.trim();
      if (!phrase || phrase.length > 55 || !/^[a-z'’,.?! -]+$/i.test(phrase)) return [];
      const row = lineSyllableAssessment(phrase, target);
      if (!row.confident || !row.words.length || row.possible[0] > target) return [];
      return [{ phrase, min: row.possible[0] }];
    });
  });
  if (slots.some((slot) => !slot?.length)) return null;

  // Four slots with four choices bound this to 256 complete candidates.
  let best = null;
  let bestScore = -1;
  function search(i, parts, minimum) {
    if (minimum > target) return;
    if (i === slots.length) {
      const line = parts.join(" ");
      if (line.length > 70) return;
      const check = lineSyllableAssessment(line, target);
      const score = anchorCount(line, anchors);
      if (check.confident && check.matches && score > bestScore) { best = line; bestScore = score; }
      return;
    }
    for (const option of slots[i]) search(i + 1, [...parts, option.phrase], minimum + option.min);
  }
  search(0, [], 0);
  return best;
}

// Word overlap is a preference among verified poems, not a requirement
// to echo the subject or reject a valid paraphrase.
function recognizableWords(value) {
  const small = new Set(["about","above","after","before","into","just","near","over","some","than","that","the","their","them","then","there","these","this","those","under","when","where","with","without","your"]);
  return new Set((value.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(word => !small.has(word)));
}

function topicConcepts(topic) {
  const generic = new Set(["red","blue","green","white","black","big","little","small","large","falls","thoughts","smells","looks","feels","great","very","really","more","much","just","long"]);
  return new Set([...recognizableWords(topic)].filter(word=>!generic.has(word)));
}

function anchorCount(line, anchors) {
  if (typeof line !== "string") return 0;
  const words = recognizableWords(line);
  return [...anchors].filter(word => words.has(word) ||
    [...words].some(used => used.length>=5 && used.length+1<word.length && word.startsWith(used))).length;
}

// Reuse literal noun phrases only when a plain prompt has an obvious
// "image [preposition] detail" structure. The action still comes from the model.
function literalSceneNouns(topic) {
  const split = topic.trim().replace(/[.!?]+$/,"").match(/^([a-z' -]{1,34})\s+(?:above|across|along|at|beside|beneath|by|in|near|on|over|under)\s+([a-z' -]{1,34})$/i);
  if (!split) return [[],[]];
  function noun(phrase) {
    const weather = phrase.match(/^(rain|snow|hail)(?: (?:falls|fell|drifts))?$/i);
    if (weather) return [weather[1].toLowerCase()];
    const article = phrase.match(/^(?:a|an|the) +([a-z]+(?: +[a-z]+){0,2})$/i);
    if (!article) return [];
    const rest = article[1].toLowerCase();
    // Reject verbs/conjuncts or token strings outside a short singular noun span.
    if (/\b(?:and|or|is|was|are|were|be|to|not|has|had|can|will|could|should|might|does|fell|falls|sits|looks|goes)\b/.test(rest)) return [];
    const words = rest.split(/ +/);
    const head = words.at(-1);
    if (head.endsWith("s") && !/ss$/.test(head)) return [];
    return [...new Set(["the " + rest, "the " + head])];
  }
  return [noun(split[1]),noun(split[2])];
}

function composeScene(scene, topic) {
  if (!scene || typeof scene !== "object") return null;
  const options = (key) => Array.isArray(scene[key]) ? [...new Set(scene[key].slice(0,8)
    .filter(x=>typeof x==="string").map(x=>x.trim())
    .filter(x=>x.length > 0 && x.length <= 42 && /^[a-zA-Z'’ -]+$/.test(x)))]:[];
  const anchors = topicConcepts(topic);
  if (!anchors.size) return null;
  // Never attach the visitor's nouns to an unrelated provider scene.
  const generated = ["image","move","place","detail","stir","moment","turn","end"].flatMap(options).join(" ");
  if (!anchorCount(generated,anchors)) return null;
  function variantBank(nouns, verbs, tails, target, canAddTiming = false, isTurn = false) {
    const found = new Map();
    for (const noun of nouns) for (const verb of verbs) for (const tail of ["",...tails]) {
      const timing = canAddTiming && !/^(?:now|still|already)\b/i.test(verb) ? ["","still","now"] : [""];
      for (const tag of timing) {
        const full = [noun,tag,verb,tail].filter(Boolean).join(" ");
        const possible = isTurn ? [...new Set([full,full
          .replace(/^I am /i,"I'm ")
          .replace(/^I will /i,"I'll ")
          .replace(/^I would /i,"I'd ")])] : [full];
        for (const line of possible) {
          if (!line || line.length > 70 || found.has(line.toLowerCase())) continue;
          const row = lineSyllableAssessment(line,target);
          if (row.matches && row.confident)
            found.set(line.toLowerCase(), {line:line[0].toUpperCase()+line.slice(1),added:tag!=="" || (isTurn && noun!=="I")});
        }
      }
    }
    return [...found.values()].sort((a,b)=>anchorCount(b.line,anchors)-anchorCount(a.line,anchors) || Number(a.added)-Number(b.added)).slice(0,24).map(x=>x.line);
  }
  const [literalImage,literalDetail] = literalSceneNouns(topic);
  const a = variantBank([...options("image"),...literalImage],options("move"),options("place"),5,true);
  const b = variantBank([...options("detail"),...literalDetail],options("stir"),options("moment"),7,true);
  const authoredTurn = options("turn").map(verb=>verb.replace(/^I +/i,""));
  const c = variantBank(["I","I can","I may","I will",""],authoredTurn,options("end"),5,true,true);
  if (process.env.VERCEL_ENV === "preview" && process.env.HAIKU_SCENE_FIRST_SMOKE === "1") {
    const roles = ["image","move","place","detail","stir","moment","turn","end"];
    console.log("HAIKU_SCENE_COUNTS " + JSON.stringify({roles:roles.map(k=>[k,options(k).length]), banks:[a.length,b.length,c.length],anchors:anchors.size,literalNouns:[literalImage.length,literalDetail.length],presentInBanks:[...anchors].map(word=>[a,b,c].map(bank=>bank.some(line=>recognizableWords(line).has(word))))}));
  }
  let best = null, bestScore = -Infinity;
  for(const x of a) for(const y of b) for(const z of c) {
    const lines=[x,y,z];
    if(new Set(lines.map(l=>l.toLowerCase())).size!==3) continue;
    const joined=lines.join(" ");
    const count=anchorCount(joined,anchors);
    if(count<Math.min(2,anchors.size)) continue;
    const separate=[...anchors].filter(anchor=>lines.filter(l=>recognizableWords(l).has(anchor)).length===1).length;
    const common=[...recognizableWords(x)].filter(word=>recognizableWords(y).has(word)).length;
    const filler = (joined.match(/\b(?:still|now)\b/gi) ?? []).length;
    const closingStyleCost = /^I (?:can|may|will) /i.test(z) ? 1 : /^I(?:\s|['’])/i.test(z) ? 0 : 2;
    const score=10*count+separate-common-4*filler-closingStyleCost;
    if(score>bestScore){bestScore=score;best=lines;}
  }
  return best;
}

function validateOracleContent(value) {
  if (typeof value?.text !== "string") throw new RosieAIError("invalid_fortune");
  const text = value.text.trim();
  if (text.length < 12 || text.length > 280 || /[\r\n<>]/.test(text)) throw new RosieAIError("invalid_fortune");
  const tone = ["positive", "uncertain", "negative"].includes(value.tone) ? value.tone : "uncertain";
  return { text, tone };
}

async function complete({ key, feature, prompt, signal, temperature, maxTokens }) {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: "Bearer " + key.trim(), "Content-Type": "application/json" },
      cache: "no-store",
      signal,
      body: JSON.stringify({
        model: MODEL,
        stream: false,
        store: false,
        temperature: temperature ?? (feature === "haiku" ? 0.77 : 0.72),
        max_tokens: maxTokens ?? (feature === "haiku" ? 700 : 230),
        response_format: { type: "json_object" },
        venice_parameters: { disable_thinking: true, enable_web_search: "off" },
        messages: [{ role: "system", content: prompt.system }, { role: "user", content: prompt.user }]
      })
    });
  } catch (error) {
    if (error?.name === "AbortError") throw new RosieAIError("timeout");
    throw new RosieAIError("provider_error");
  }

  if (!response.ok) {
    throw new RosieAIError(response.status === 429 ? "provider_rate_limit" : "provider_error");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new RosieAIError("invalid_json"); }
  if (data?.choices?.[0]?.finish_reason === "length") throw new RosieAIError("truncated_response");
  return parseJson(data?.choices?.[0]?.message?.content);
}

export async function generateRosieAnswer({ feature, input, key, pet = "rosie" }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), feature === "haiku" ? 26000 : 17500);
  try {
    const firstPrompt = makeRosiePrompt(feature, input, pet);
    if (feature === "oracle") {
      return validateOracleContent(await complete({ key, feature, prompt: firstPrompt, signal: controller.signal }));
    }

    const sceneFirst = process.env.VERCEL_ENV === "preview" && process.env.HAIKU_SCENE_FIRST_SMOKE === "1";
    let best = null;
    let lastFormatError = null;
    const anchors = topicConcepts(input.topic);
    const threshold = Math.min(2,anchors.size);

    // Three attempts maximum. CMU pronunciation entries determine metre;
    // the model gets exact per-word feedback for revisions.
    for (let attempt = 0; attempt < 3; attempt++) {
      const prompt = sceneFirst ? (attempt === 0 ? makeHaikuScenePrompt(input,pet) : attempt === 1 ? firstPrompt : makeHaikuRepairPrompt(input, best?.lines || [], best?.meter?.rows || [], best && !best.meter.verified ? 'metre' : 'format', pet)) : attempt === 0
        ? firstPrompt
        : attempt === 1
          ? best?.meter.verified
            ? firstPrompt
            : makeHaikuRepairPrompt(input, best?.lines || [], best?.meter?.rows || [], best ? "metre" : "format", pet)
          : makeHaikuScenePrompt(input, pet);
      try {
        const output = await complete({
          key, feature, prompt, signal: controller.signal,
          temperature: sceneFirst && attempt===0 ? 0.36 : attempt === 0 ? 0.84 : attempt === 2 ? 0.44 : 0.62,
          maxTokens: attempt === 0 ? 1150 : 1650
        });
        const options = Array.isArray(output?.poems) ? output.poems.slice(0, 6) : [output];
        const repaired = repairWithLineOptions(output, best, input.topic);
        const composed = composeScene(output?.scene, input.topic);
        if (sceneFirst) console.log('HAIKU_SCENE_ATTEMPT ' + JSON.stringify({pet,variation:input.variation,attempt,receivedScene:!!output?.scene,composed:!!composed}));
        if (composed) options.push({lines:composed});
        if (repaired) options.push(repaired);
        let usable = 0;
        const verified = [];
        for (const option of options) {
          let lines;
          try { lines = validateHaikuContent(option); }
          catch { continue; }
          usable++;
          const meter = meterAssessment(lines);
          const unknownWords = meter.rows.reduce((sum, row) => sum + row.words.filter(word => !word.known).length, 0);
          const verifiedRows = meter.rows.filter(row => row.matches && row.confident).length;
          const candidate = { lines, meter, attempt, unknownWords, verifiedRows };
          // Prefer a dictionary-verifiable draft on equal metrical distance,
          // so a name with guessed syllables cannot trap every repair attempt.
          if (!best || verifiedRows > best.verifiedRows ||
              (verifiedRows === best.verifiedRows && (meter.score < best.meter.score ||
              (meter.score === best.meter.score && unknownWords < best.unknownWords)))) best = candidate;
          if (meter.verified) verified.push({lines, revised:attempt > 0, metre:"verified", counts:meter.counts});
        }
        if (verified.length) {
          const overlap = ({lines}) => anchorCount(lines.join(" "), anchors);
          verified.sort((a,b) => overlap(b) - overlap(a));
          if (overlap(verified[0]) >= threshold) return verified[0];
        }
        if (!usable) throw new RosieAIError("invalid_poem");
      } catch (error) {
        if (!(error instanceof RosieAIError)) throw error;
        if (["provider_error", "provider_rate_limit", "timeout"].includes(error.code)) {
          if (!best) throw error;
          break;
        }
        if (sceneFirst) console.log('HAIKU_SCENE_ATTEMPT ' + JSON.stringify({pet,variation:input.variation,attempt,error:error.code}));
        lastFormatError = error;
        // Best poem survives a malformed revision; don't lose an original.
      }
    }
    // Strict means strict: never publish a 6/6/6 poem as a 5/7/5 haiku.
    // A genuine generation failure is more honest than an inaccurately metered verse.
    if (!best) throw lastFormatError || new RosieAIError("invalid_poem");
    throw new RosieAIError("invalid_metre");
  } finally {
    clearTimeout(timer);
  }
}

