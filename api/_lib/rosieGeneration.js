import { makeHaikuRepairPrompt, makeHaikuScenePrompt, makeRosiePrompt } from "./rosiePrompts.js";

const ENDPOINT = "https://api.venice.ai/api/v1/chat/completions";
const MODEL = "olafangensan-glm-4.7-flash-heretic";
// Haiku's strict phonetic 5/7/5 gate is beyond the flash model's counting
// ability: most of its drafts failed metre verification and generation
// errored more often than it succeeded. Haiku therefore tries a stronger
// instruction-following model first and falls back to the original model
// whenever the stronger one is unavailable, so a bad model id or outage
// can never make generation worse than it was. Oracle keeps the original.
const HAIKU_MODELS = ["llama-3.3-70b", MODEL];
// Use the pronunciation dictionary, never a count of written vowel groups.
import { assessHaikuMeter, lineSyllableAssessment, pronunciationOptions } from "./rosieMeter.js";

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

// Common poetic synonyms for frequent subjects. A haiku about "sunrise"
// that says "dawn" is on-topic; the verbatim-stem gate alone rejected
// exactly those poems, which is why a few ordinary subjects could never
// generate at all while others worked.
const TOPIC_SYNONYMS = { sunrise:["dawn","sun","morning"], sunset:["dusk","sun","evening"], ocean:["sea","wave","waves"], sea:["ocean","waves"], garden:["flowers","flower","soil","plants","blooms"], rain:["drizzle","storm"], rainy:["rain","drizzle"], snow:["frost","winter"], winter:["snow","frost"], cheese:["cheddar","brie"], cat:["kitten","kitty"], dog:["puppy"], moon:["moonlight"] };
function expandedAnchors(anchors) {
  const out = new Set(anchors);
  for (const a of anchors) for (const s of TOPIC_SYNONYMS[a] || []) out.add(s);
  return out;
}

function topicConcepts(topic) {
  const generic = new Set(["red","blue","green","white","black","big","little","small","large","falls","thoughts","smells","looks","feels","great","very","really","more","much","just","long"]);
  return new Set([...recognizableWords(topic)].filter(word=>!generic.has(word)));
}

// In a plain image/detail scene, require both literal noun heads. Two
// words from just the detail (e.g. "frozen pond") cannot replace the kite.
function literalHeadConcepts(topic) {
  const [image,detail] = literalSceneNouns(topic);
  if (!image.length || !detail.length) return new Set();
  return new Set([image.at(-1).split(" ").at(-1),detail.at(-1).split(" ").at(-1)]);
}

function anchorCount(line, anchors) {
  if (typeof line !== "string") return 0;
  const words = recognizableWords(line);
  // A subject stays recognizable across its own word forms: rain counts for
  // "rainy window", stole for "a stolen sandwich". A shared stem of four or
  // more letters is topical evidence, not a different subject.
  const sharesStem = (a, b) => {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i >= 4;
  };
  return [...anchors].filter(word => words.has(word) ||
    [...words].some(used => sharesStem(used, word))).length;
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

const MODALS = new Set(["can","could","may","might","must","shall","should","will","would"]);
const IRREGULAR_VERBS = new Map([["be", "is"],["have", "has"],["do", "does"],["go", "goes"]]);
const TO_BASE = new Map([["am","be"],["are","be"],...Array.from(IRREGULAR_VERBS, ([stem, third]) => [third, stem])]);
const IRREGULAR_PLURALS = new Set(["people","children","men","women","teeth","feet","mice","geese","oxen"]);
const NUMBER_AMBIGUOUS = new Set(["deer","fish","sheep","series","species","means","headquarters","police","cattle"]);
const BARE_MASS_NOUNS = new Set(["rain","snow","hail","wind","light","sunlight","silence","ice","mist","fog","water","thunder","cheese","grass","dust","sand","lightning","steam","smoke","air"]);
const NUMBER_NEUTRAL_SUBJECT = /^(?:the|some|any|no|my|your|his|her|its|our|their|each|every|one|two|three|four|five|both|all|several|many|a|an|this|that|these|those)\b/i;

function thirdPerson(word) {
  if(IRREGULAR_VERBS.has(word)) return IRREGULAR_VERBS.get(word);
  if(/[^aeiou]y$/.test(word)) return word.slice(0,-1)+"ies";
  if(/(?:s|sh|ch|x|z|o)$/.test(word)) return word+"es";
  return word+"s";
}

// Infer a bare stem only when the word and its inflection are in the
// pronunciation lexicon. Never manufacture an unverified inflection.
function verbStems(word) {
  if (TO_BASE.has(word)) return [TO_BASE.get(word)];
  const base = new Set();
  for(const option of [
    word.endsWith("ies") ? word.slice(0,-3)+"y" : "",
    word.endsWith("es") ? word.slice(0,-2) : "",
    word.endsWith("s") ? word.slice(0,-1) : "",
  ]) {
    if(option && thirdPerson(option) === word && pronunciationOptions(option).known) base.add(option);
  }
  if (base.size === 0 && pronunciationOptions(word).known &&
      (pronunciationOptions(thirdPerson(word)).known || !/(?:ing|ed|en)$/.test(word))) base.add(word);
  return [...base];
}

function describeSubject(raw) {
  const words = raw.trim().split(/ +/);
  const first = words[0]?.toLowerCase(), head = words.at(-1)?.toLowerCase();
  if (!head || !/^[a-z'-]+$/i.test(head) || words.length>5 ||
      /\b(?:and|or|but|than|is|was|were|are|seems|who|that is)\b/i.test(raw)) return null;
  const single = /^(?:a|an|this|that|each|every|one)$/i.test(first);
  const multiple = /^(?:these|those|two|three|four|five|both|several|many)$/i.test(first);
  if(single && IRREGULAR_PLURALS.has(head)) return null;
  const marked = single ? "singular" : multiple || IRREGULAR_PLURALS.has(head) ? "plural" : null;
  const known = pronunciationOptions(head).known;
  const uncertain = !known || NUMBER_AMBIGUOUS.has(head) || (/s$/.test(head) && !/ss$/.test(head)) ||
    /\b(?:of|with|near|on|in|under|by)\b/i.test(raw);
  let subject = raw;
  const title = words.every(word=>/^[A-Z][a-z]+$/.test(word)) && /^(?:[A-Z][a-z]+ ){1,}[A-Z][a-z]+$/.test(raw);
  if(!NUMBER_NEUTRAL_SUBJECT.test(raw) && !BARE_MASS_NOUNS.has(head) && !title) {
    subject = "the " + raw[0].toLowerCase()+raw.slice(1);
  }
  return {subject, number:marked ?? (uncertain ? "unknown" : "singular")};
}

// No POS model can certify arbitrary verse. Here each provider slot is
// contractually a short noun phrase or a bare present action; reject shapes
// outside that contract instead of joining an uninflected action blindly.
export function agreeScenePredicate(noun, raw, isTurn = false) {
  const described = isTurn ? {subject:noun, number:"base"} : describeSubject(noun);
  if (!described) return null;
  const match = raw.trim().match(/^([a-z]+)(?: +(.+))?$/i);
  if(!match) return null;
  let head = match[1].toLowerCase(), suffix = match[2] ?? "";
  let modal = "";
  if(MODALS.has(head)){
    if(isTurn && (!noun || noun.includes(" "))) return null;
    const next=suffix.match(/^([a-z]+)(?: +(.+))?$/i);
    if(!next) return null;
    modal=head+" "; head=next[1].toLowerCase(); suffix=next[2] ?? "";
  }
  const stems = verbStems(head);
  const scope = described.number;
  const options = new Set(stems.map(stem => modal ? modal+stem
    : scope === "singular" ? (pronunciationOptions(thirdPerson(stem)).known ? thirdPerson(stem) : "may "+stem)
    : scope === "plural" && stem==="be" ? "are"
    : isTurn && stem==="be" && /^I$/i.test(noun) ? "am"
    : scope === "unknown" ? "may "+stem : stem));
  if(options.size!==1) return null;
  const normalized = [...options][0];
  return {subject:described.subject,predicate:[normalized,suffix].filter(Boolean).join(" ")};
}

function composeScene(scene, topic) {
  if (!scene || typeof scene !== "object") return null;
  const options = (key) => Array.isArray(scene[key]) ? [...new Set(scene[key].slice(0,8)
    .filter(x=>typeof x==="string").map(x=>x.trim())
    .filter(x=>x.length > 0 && x.length <= 42 && /^[a-zA-Z'’ -]+$/.test(x)))]:[];
  const anchors = expandedAnchors(topicConcepts(topic));
  const requirements = literalHeadConcepts(topic);
  if (!anchors.size) return null;
  // Never attach the visitor's nouns to an unrelated provider scene.
  const generated = ["image","move","place","detail","stir","moment","turn","end"].flatMap(options).join(" ");
  if (!anchorCount(generated,anchors)) return null;
  function variantBank(nouns, verbs, tails, target, canAddTiming = false, isTurn = false) {
    const found = new Map();
    for (const noun of nouns) for (const verb of verbs) for (const tail of ["",...tails]) {
      const agreed = agreeScenePredicate(noun,verb,isTurn);
      if(!agreed) continue;
      const timing = canAddTiming && !/^(?:now|still|already|can|may|will)\b/i.test(agreed.predicate) ? ["","still","now"] : [""];
      for (const tag of timing) {
        const full = [agreed.subject,tag,agreed.predicate,tail].filter(Boolean).join(" ");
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
  let best = null, bestScore = -Infinity;
  for(const x of a) for(const y of b) for(const z of c) {
    const lines=[x,y,z];
    if(new Set(lines.map(l=>l.toLowerCase())).size!==3) continue;
    const joined=lines.join(" ");
    const count=anchorCount(joined,anchors);
    const needed = requirements.size ? Math.min(2,anchors.size) : Math.min(1,anchors.size);
    if(count<needed || anchorCount(joined,requirements)<requirements.size) continue;
    const separate=[...anchors].filter(anchor=>lines.filter(l=>recognizableWords(l).has(anchor)).length===1).length;
    const common=[...recognizableWords(x)].filter(word=>recognizableWords(y).has(word)).length;
    const filler = (joined.match(/\b(?:still|now)\b/gi) ?? []).length;
    const closingStyleCost = /^I (?:can|may|will) /i.test(z) ? 1 : /^I(?:\s|['’])/i.test(z) ? 0 : 2;
    const score=10*count+separate-common-4*filler-closingStyleCost;
    if(score>bestScore){bestScore=score;best=lines;}
  }
  return best;
}

function makeSceneRetryPrompt(input,pet) {
  const prompt=makeHaikuScenePrompt(input,pet);
  return {...prompt,user:prompt.user+"\nUse a fresh image and action for the same subject. Fill every requested field with its full set of alternatives. Keep both concrete subject concepts explicitly present."};
}

function validateOracleContent(value) {
  if (typeof value?.text !== "string") throw new RosieAIError("invalid_fortune");
  const text = value.text.trim();
  if (text.length < 12 || text.length > 280 || /[\r\n<>]/.test(text)) throw new RosieAIError("invalid_fortune");
  const tone = ["positive", "uncertain", "negative"].includes(value.tone) ? value.tone : "uncertain";
  return { text, tone };
}

async function complete({ key, feature, prompt, signal, temperature, maxTokens }) {
  const models = feature === "haiku" ? HAIKU_MODELS : [MODEL];
  let response = null;
  let lastStatus = 0;
  for (const model of models) {
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: "Bearer " + key.trim(), "Content-Type": "application/json" },
        cache: "no-store",
        signal,
        body: JSON.stringify({
          model,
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
      response = null;
      lastStatus = 0;
      continue;
    }
    if (response.ok) break;
    lastStatus = response.status;
    response = null;
  }

  if (!response) {
    throw new RosieAIError(lastStatus === 429 ? "provider_rate_limit" : "provider_error");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new RosieAIError("invalid_json"); }
  if (data?.choices?.[0]?.finish_reason === "length") throw new RosieAIError("truncated_response");
  return parseJson(data?.choices?.[0]?.message?.content);
}

// Deterministic last resort for near-miss drafts: one small edit per line
// (drop a word, or add a common filler) chosen only when the pronunciation
// dictionary verifies the result. This is the same trick the scene composer
// already uses with its "still"/"now" timing tags, applied to the model's
// own best draft instead of discarding a poem that misses by a syllable.
const METER_FILLERS = ["still","now","just","even","ever","once","here","there","home","far","near","soft","sweet","bright","dark","warm","cool","cold","deep","wild","free","small","great","long","full","softly","gently","slowly","quietly","again","today","tonight","outside","inside","alone","always","never"];
const METER_PHRASES = ["once more","at last","at dawn","at dusk","in spring","in the rain","no more","for now","as well","up high","down low","in time","at night","by day"];
function repairMeterLocally(lines, anchors) {
  const targets = [5, 7, 5];
  const out = [];
  for (let i = 0; i < 3; i++) {
    const line = lines[i];
    const row = lineSyllableAssessment(line, targets[i]);
    if (row.matches && row.confident) { out.push(line); continue; }
    const words = line.split(/\s+/).filter(Boolean);
    const candidates = [];
    // One edit: drop a word, or add a filler word in any slot.
    for (let j = 0; j < words.length; j++) {
      if (words.length <= 2) break;
      candidates.push(words.filter((_, k) => k !== j).join(" "));
    }
    for (const filler of METER_FILLERS) {
      candidates.push([filler, ...words].join(" "));
      candidates.push([...words, filler].join(" "));
      if (words.length >= 2) candidates.push([...words.slice(0, -1), filler, words[words.length - 1]].join(" "));
    }
    // One edit: add a short phrase at either end.
    for (const phrase of METER_PHRASES) {
      candidates.push([phrase, ...words].join(" "));
      candidates.push([...words, phrase].join(" "));
    }
    // Two edits: drop a word and add a filler, or drop two words.
    for (let j = 0; j < words.length; j++) {
      for (const filler of METER_FILLERS) {
        const rest = words.filter((_, k) => k !== j);
        candidates.push([filler, ...rest].join(" "));
        candidates.push([...rest, filler].join(" "));
      }
      for (let k = j + 1; k < words.length; k++) {
        if (words.length <= 3) break;
        candidates.push(words.filter((_, m) => m !== j && m !== k).join(" "));
      }
    }
    const lineAnchors = [...anchors].filter(a => anchorCount(line, new Set([a])) > 0);
    let chosen = null;
    for (const candidate of candidates) {
      const check = lineSyllableAssessment(candidate, targets[i]);
      if (!check.matches || !check.confident) continue;
      if (lineAnchors.length && !lineAnchors.every(a => anchorCount(candidate, new Set([a])) > 0)) continue;
      chosen = candidate;
      break;
    }
    if (!chosen) return null;
    out.push(chosen[0].toUpperCase() + chosen.slice(1));
  }
  return out;
}

function tryLocalRepair(candidateLines, anchors, requirements, threshold) {
  const repairedLines = repairMeterLocally(candidateLines, anchors);
  if (!repairedLines) return null;
  const meter = meterAssessment(repairedLines);
  if (!meter.verified) return null;
  if (anchorCount(repairedLines.join(" "), anchors) < threshold) return null;
  if (anchorCount(repairedLines.join(" "), requirements) < requirements.size) return null;
  return { lines: repairedLines, revised: true, metre: "verified", counts: meter.counts };
}

export async function generateRosieAnswer({ feature, input, key, pet = "rosie" }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), feature === "haiku" ? 26000 : 17500);
  try {
    const firstPrompt = makeRosiePrompt(feature, input, pet);
    if (feature === "oracle") {
      return validateOracleContent(await complete({ key, feature, prompt: firstPrompt, signal: controller.signal }));
    }

    let best = null;
    let lastFormatError = null;
    const anchors = expandedAnchors(topicConcepts(input.topic));
    const requirements = literalHeadConcepts(input.topic);
    // Literal scenes keep the two-head requirement below; any other topic is
    // recognizable when one principal concept survives in the poem. Requiring
    // every word of a short topic verbatim (both "stolen" AND "sandwich")
    // rejected most verified poems for ordinary two-word subjects.
    const threshold = requirements.size ? Math.min(2,anchors.size) : Math.min(1,anchors.size);

    // Compose metrical lines from freshly generated scene parts first.
    // A free-verse draft and one targeted repair share the same deadline.
    for (let attempt = 0; attempt < 3; attempt++) {
      const sceneRetry = attempt === 1 && !best;
      const prompt = attempt === 0
        ? makeHaikuScenePrompt(input, pet)
        : attempt === 1
          ? sceneRetry ? makeSceneRetryPrompt(input,pet) : firstPrompt
          : makeHaikuRepairPrompt(input, best?.lines || [], best?.meter?.rows || [], best && !best.meter.verified ? "metre" : "format", pet);
      try {
        const output = await complete({
          key, feature, prompt, signal: controller.signal,
          temperature: attempt === 0 || sceneRetry ? 0.36 : attempt === 2 ? 0.44 : 0.62,
          maxTokens: attempt === 0 ? 1150 : 1650
        });
        const options = Array.isArray(output?.poems) ? output.poems.slice(0, 6) : [output];
        const repaired = repairWithLineOptions(output, best, input.topic);
        const composed = composeScene(output?.scene, input.topic);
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
          const topical = verified.find(poem =>
            overlap(poem) >= threshold && anchorCount(poem.lines.join(" "),requirements) >= requirements.size);
          if (topical) return topical;
        }
        if (attempt === 2) for (const option of options) {
          let candidateLines;
          try { candidateLines = validateHaikuContent(option); } catch { continue; }
          const candidateMeter = meterAssessment(candidateLines);
          if (candidateMeter.verified || candidateMeter.score > 6) continue;
          const repaired = tryLocalRepair(candidateLines, anchors, requirements, threshold);
          if (repaired) return repaired;
        }
        if (!usable) throw new RosieAIError("invalid_poem");
      } catch (error) {
        if (!(error instanceof RosieAIError)) throw error;
        if (["provider_error", "provider_rate_limit", "timeout"].includes(error.code)) {
          if (!best) throw error;
          break;
        }
        lastFormatError = error;
        // Best poem survives a malformed revision; don't lose an original.
      }
    }
    // One deterministic near-miss repair of the best draft before giving up:
    // a poem that misses by a syllable or two is edited, verified again by
    // the dictionary, and still has to pass the same topical gate.
    if (best && !best.meter.verified && best.meter.score <= 6) {
      const repaired = tryLocalRepair(best.lines, anchors, requirements, threshold);
      if (repaired) return repaired;
    }
    // Strict means strict: never publish a 6/6/6 poem as a 5/7/5 haiku.
    // A genuine generation failure is more honest than an inaccurately metered verse.
    if (!best) throw lastFormatError || new RosieAIError("invalid_poem");
    throw new RosieAIError("invalid_metre");
  } finally {
    clearTimeout(timer);
  }
}

