import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import handler from "../api/rosie-ai.js";
import { agreeScenePredicate } from "../api/_lib/rosieGeneration.js";
import { relevantRosieBackground, rosiePersonaFor, ROSIE_BACKGROUND } from "../api/_lib/rosiePersona.js";
import { makeRosiePrompt } from "../api/_lib/rosiePrompts.js";
import { assessHaikuMeter, pronunciationOptions, lineSyllableAssessment } from "../api/_lib/rosieMeter.js";

async function invoke(body, method = "POST") {
  const res = {
    code: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.code = code; return this; },
    json(payload) { this.payload = payload; return this; }
  };
  await handler({ method, headers: { "x-forwarded-for": `test-${randomUUID()}` }, body }, res);
  return res;
}

test("only supported feature names and validated input reach the provider", async () => {
  assert.equal((await invoke({ feature: "unknown" })).code, 400);
  assert.equal((await invoke({ feature: "haiku", topic: "", mood: "zen", variation: 0 })).code, 400);
  assert.equal((await invoke({ feature: "haiku", topic: "rain", mood: "wrong", variation: 0 })).code, 400);
  assert.equal((await invoke({ feature: "oracle", question: "" })).code, 400);
  assert.equal((await invoke({}, "GET")).code, 405);
});

test("without a key, AI fails closed so clients can use their curated fallback", async () => {
  const original = process.env.VENICE_API_KEY;
  try {
    delete process.env.VENICE_API_KEY;
    const res = await invoke({ feature: "haiku", topic: "thunderstorm", mood: "zen", variation: 0 });
    assert.equal(res.code, 503);
    assert.equal(res.payload.error, "ai_unavailable");
  } finally {
    if (original === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = original;
  }
});

test("haiku and oracle keep input details and return bounded parsed output", async () => {
  const originalKey = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  const providerBodies = [];
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    providerBodies.push(body);
    const text = body.messages[0].content.includes("Invent fresh English fragments")
      ? JSON.stringify({ lines: ["Thunder shakes the pines", "Rosie sleeps beside the fire", "Rain fades into dawn"] })
      : JSON.stringify({ text: "Yes, take the trip. Even a Shiba knows a good adventure when she sniffs one.", tone: "positive" });
    return { ok: true, json: async () => ({ choices: [{ message: { content: text } }] }) };
  };
  try {
    const haiku = await invoke({ feature: "haiku", topic: "Rosie sleeping through a thunderstorm", mood: "sweet", variation: 0 });
    assert.equal(haiku.code, 200);
    assert.equal(haiku.payload.lines.length, 3);
    assert.equal(haiku.payload.feature, "haiku");
    assert.match(providerBodies[0].messages[1].content, /thunderstorm/);
    const oracle = await invoke({ feature: "oracle", question: "Should I take the trip?" });
    assert.equal(oracle.code, 200);
    assert.equal(oracle.payload.tone, "positive");
    assert.match(providerBodies[1].messages[1].content, /take the trip/);
    assert.equal(providerBodies[0].venice_parameters.enable_web_search, "off");
  } finally {
    if (originalKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test("rejects malformed upstream output rather than passing it to the UI", async () => {
  const originalKey = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "not-json" } }] }) });
  try {
    const res = await invoke({ feature: "oracle", question: "What next?" });
    assert.equal(res.code, 503);
    assert.equal(res.payload.error, "invalid_json");
  } finally {
    if (originalKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test("Rosie's background contains all canonical facets without flooding generic responses", () => {
  const archive = ROSIE_BACKGROUND.map(item => item.fact).join(" ");
  for (const clue of [
    "Doctor of Cheese", "treats", "naps", "digging", "squirrels", "cats",
    "baths", "vacuum", "mail carrier", "sheds", "pedigree",
    "thunder and fireworks", "Japan", "South Florida", "garbage",
    "leash", "belly scratches", "tail wags"
  ]) assert.match(archive, new RegExp(clue, "i"), clue);
  const neutral = rosiePersonaFor("What should I do about my next job interview?");
  assert.match(neutral, /genius Shiba Inu/);
  assert.match(neutral, /extraordinary longevity/);
  assert.doesNotMatch(neutral, /Doctor of Cheese|cheese|squirrels|treats|naps|mail carrier|vacuum|Japan/i);
  const cheese = rosiePersonaFor("Does aged Manchego taste better than Gouda?");
  assert.match(cheese, /Doctor of Cheese/);
  assert.doesNotMatch(cheese, /mail carrier|baths|pursues squirrels/);
  assert.deepEqual(relevantRosieBackground("How do I prepare for a job interview?"), []);
  assert.ok(relevantRosieBackground("Should I nap, eat cheese, or chase a cat?").length <= 2);
});

test("haiku and Oracle prompts prioritize the actual subject, not a dedication", () => {
  const haiku = makeRosiePrompt("haiku", {
    topic: "Rosie hides from a thunderstorm", mood: "zen", variation: 3
  });
  assert.match(haiku.system, /subject is NOT a dedication/i);
  assert.match(haiku.user, /HAIKU SUBJECT - WRITE ABOUT THIS/);
  assert.match(haiku.user, /thunderstorm/);
  assert.match(haiku.system, /thunder and fireworks frighten her/);
  assert.doesNotMatch(haiku.system, /Doctor of Cheese|mail carrier/);
  const oracle = makeRosiePrompt("oracle", { question: "What should I do about my promotion?" });
  assert.match(oracle.system, /central dilemma/);
  assert.doesNotMatch(oracle.system, /Doctor of Cheese|cheese|treats|mail carrier|squirrels|naps/i);
  assert.match(oracle.user, /promotion/);
});

test("off-meter haiku triggers one subject-preserving revision before display", async () => {
  const originalKey = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  globalThis.fetch = async (_url, init) => {
    calls++;
    const payload = JSON.parse(init.body);
    if (calls === 2) assert.match(payload.messages[1].content, /thunderstorm/);
    const poem = calls === 1
      ? { lines: ["Clouds", "Dogs", "Rain"] }
      : { lines: ["Thunder shakes the pines", "Rosie sleeps beside the fire", "Rain fades into dawn"] };
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(poem) } }] }) };
  };
  try {
    const res = await invoke({ feature: "haiku", topic: "Rosie sleeping during a thunderstorm", mood: "sweet", variation: 1 });
    assert.equal(res.code, 200);
    assert.equal(calls, 2);
    assert.equal(res.payload.revised, true);
    assert.match(res.payload.lines.join(" "), /Thunder/);
  } finally {
    if (originalKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test("off-meter generation is rejected rather than presented as verified 5-7-5", async () => {
  const originalKey = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  let calls = 0;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  globalThis.fetch = async () => {
    calls++;
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ lines: ["Rain", "Dog", "Sun"] }) } }] }) };
  };
  try {
    const res = await invoke({ feature: "haiku", topic: "The dentist", mood: "existential", variation: 0 });
    assert.equal(calls, 3);
    assert.equal(res.code, 503);
    assert.equal(res.payload.error, "invalid_metre");
    assert.equal(res.payload.lines, undefined);
  } finally {
    if (originalKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test("consecutive haiku generations return originals instead of failing after the first", async () => {
  const originalKey = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  let requests = 0;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  globalThis.fetch = async (_url, init) => {
    requests++;
    const body = JSON.parse(init.body);
    assert.match(body.messages[1].content, /sunflowers/i);
    // Deliberately imperfect metre, structurally valid and specific.
    const lines = ["Sunflowers lean in", "I inspect the garden gate", "I approve this sun"];
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ lines }) } }] }) };
  };
  try {
    for (let variation = 0; variation < 3; variation++) {
      const res = await invoke({ feature: "haiku", topic: "sunflowers in the garden", mood: "savage", variation });
      assert.equal(res.code, 200);
      assert.equal(res.payload.feature, "haiku");
      assert.equal(res.payload.lines.length, 3);
    }
    assert.ok(requests >= 3);
  } finally {
    if (originalKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test("haiku prompts carry a discernible Rosie perspective without obligatory dog clichés", () => {
  const a = makeRosiePrompt("haiku", { topic: "a distant comet", mood: "existential", variation: 0 });
  assert.match(a.system, /intelligent Shiba Inu|brilliant Shiba Inu/);
  assert.match(a.system, /Rosie's own sensibility/);
  assert.match(a.system, /distinctively Shiba point of view|canine-specific observation/);
  assert.match(a.user, /distant comet/);
  assert.doesNotMatch(a.system, /Doctor of Cheese|She pursues squirrels/);
});


test("North American dictionary recognizes genuine 5/7/5 and pronunciation alternatives", () => {
  const exact = assessHaikuMeter([
    "Bright stars crown the night",
    "My nose finds the hidden path",
    "Cheese waits on the plate"
  ]);
  assert.deepEqual(exact.counts, [5,7,5]);
  assert.equal(exact.verified, true);
  assert.equal(pronunciationOptions("Rosie").counts[0], 2);
  assert.ok(pronunciationOptions("every").counts.includes(2));
  const wrong = assessHaikuMeter(["Rain", "Dogs", "Sky"]);
  assert.equal(wrong.verified, false);
  assert.ok(wrong.score > 0);
});

test("phonetic repair tells Venice the line and spoken syllable counts", async () => {
  const oldKey = process.env.VENICE_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  const calls = [];
  globalThis.fetch = async (_url, opts) => {
    const request = JSON.parse(opts.body);
    calls.push(request);
    const poem = calls.length < 3
      ? { lines: ["One", "Far far", "Night"] }
      : { lines: ["Bright stars crown the night", "My nose finds the hidden path", "Cheese waits on the plate"] };
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(poem) } }] }) };
  };
  try {
    const result = await invoke({ feature: "haiku", topic: "Bright stars", mood: "zen", variation: 2 });
    assert.equal(result.code, 200);
    assert.equal(result.payload.metre, "verified");
    assert.equal(result.payload.revised, true);
    assert.equal(calls.length, 3);
    assert.match(calls[2].messages[1].content, /phonetic syllable counts/i);
    assert.match(calls[2].messages[1].content, /TARGET 5/);
    assert.match(calls[2].messages[1].content, /Bright stars/);
  } finally {
    if (oldKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = oldKey;
    globalThis.fetch = oldFetch;
  }
});

test("screenshots' six-syllable breakfast opening is not labeled as five", () => {
  const row = lineSyllableAssessment("A rich warm scent floats in", 5);
  assert.equal(row.count, 6);
  assert.equal(row.matches, false);
});

test("choose a verified 5-7-5 haiku from several creative candidates without an extra provider call", async () => {
  const oldKey = process.env.VENICE_API_KEY;
  const oldFetch = globalThis.fetch;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  let requests = 0;
  globalThis.fetch = async (_url, options) => {
    requests++;
    const body = JSON.parse(options.body);
    if (requests === 1) return {ok:true,json:async()=>({choices:[{message:{content:"{}"}}]})};
    assert.match(body.messages[0].content, /Invent fresh English fragments/);
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              poems: [
                { lines: ["A rich warm scent floats in", "on wooden floor", "I claim this golden hour"] },
                { lines: ["Hot toast crowns my plate", "My nose finds the breakfast feast", "I claim the first bite"] },
                { lines: ["One", "The sun", "Two"] }
              ]
            })
          }
        }]
      })
    };
  };
  try {
    const response = await invoke({ feature: "haiku", topic: "a breakfast feast", mood: "savage", variation: 0 });
    assert.equal(response.code, 200);
    assert.equal(response.payload.metre, "verified");
    assert.deepEqual(response.payload.counts, [5, 7, 5]);
    assert.deepEqual(response.payload.lines,
      ["Hot toast crowns my plate", "My nose finds the breakfast feast", "I claim the first bite"]);
    assert.equal(requests, 2);
  } finally {
    if (oldKey === undefined) delete process.env.VENICE_API_KEY;
    else process.env.VENICE_API_KEY = oldKey;
    globalThis.fetch = oldFetch;
  }
});


test("curly and straight contractions use the same pronunciation", () => {
  for (const word of ["don't", "can't", "it's"]) {
    const straight = pronunciationOptions(word);
    const curly = pronunciationOptions(word.replace("'", "’"));
    assert.equal(straight.known, true);
    assert.deepEqual(curly, straight);
  }
});


test("line-level repair keeps verified lines and selects exact alternatives without changing the subject", async () => {
  const key = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  let calls = 0;
  globalThis.fetch = async (_url, options) => {
    calls++;
    const request = JSON.parse(options.body);
    if (calls === 3) {
      assert.match(request.messages[1].content, /VERIFIED: leave this line unchanged/);
      assert.match(request.messages[0].content, /six distinct/);
    }
    const value = calls < 3
      ? {lines:["Bright stars crown the night","I look at the stars","Cheese waits on the plate"]}
      : {lineOptions:[["Wrong first line"],["Too short","My nose finds the hidden path"],["Wrong last line"]]};
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(value)}}]})};
  };
  try {
    const res=await invoke({feature:"haiku",topic:"Bright stars",mood:"zen",variation:0});
    assert.equal(res.code,200);
    assert.equal(calls,3);
    assert.deepEqual(res.payload.lines,["Bright stars crown the night","My nose finds the hidden path","Cheese waits on the plate"]);
    assert.deepEqual(res.payload.counts,[5,7,5]);
    assert.equal(res.payload.metre,"verified");
  } finally {
    if(key===undefined)delete process.env.VENICE_API_KEY;else process.env.VENICE_API_KEY=key;
    globalThis.fetch=originalFetch;
  }
});


const phraseRepairCases = [
  {
    pet: "rosie", topic: "A red kite above a frozen pond",
    draft: ["A red kite climbs high", "I tug the thin string with my teeth", "The pond keeps its cool"],
    wholeOptions: [["Leave alone"], ["I can tug the thin string with my teeth"], ["Leave alone"]],
    slots: [null, [["My teeth","My sharp teeth"], ["hold the thin kite string","hold tight to the thin kite string"]], null],
    poem: ["A red kite climbs high", "My teeth hold the thin kite string", "The pond keeps its cool"],
  },
  {
    pet: "rosie", topic: "Rain on a tin roof",
    draft: ["Rain beats on our tin roof", "The tin roof hums its tune", "I sleep through its show"],
    wholeOptions: [["Rain beats on a tin roof"], ["The tin roof sings its tune"], ["Leave alone"]],
    slots: [
      [["Cool rain beats","Rain beats"], ["on our tin roof","on tin"]],
      [["The tin roof hums","The wet tin roof hums"], ["its tune","an old song"]],
      null
    ],
    poem: ["Cool rain beats on tin", "The tin roof hums an old song", "I sleep through its show"],
  },
  {
    pet: "teddy", topic: "Snow falls on a red barn",
    draft: ["Snow falls on the red barn", "The drifts lift their white paws up", "I bow like a star"],
    wholeOptions: [["Snow falls upon the red barn"], ["Leave alone"], ["Leave alone"]],
    slots: [[["Snow wraps up","Snow drapes"], ["the red barn","the old red barn"]], null, null],
    poem: ["Snow drapes the red barn", "The drifts lift their white paws up", "I bow like a star"],
  },
];

for (const f of phraseRepairCases) {
  test(`live failure scenario (mock provider): ${f.pet} / ${f.topic}`, async () => {
    const key = process.env.VENICE_API_KEY;
    const originalFetch = globalThis.fetch;
    process.env.VENICE_API_KEY = "test-key-do-not-deploy";
    let calls = 0;
    let sharedSignal;
    globalThis.fetch = async (_url, options) => {
      calls++;
      const request = JSON.parse(options.body);
      if (calls === 1) sharedSignal = options.signal;
      assert.equal(options.signal, sharedSignal, "one deadline covers all requests");
      assert.match(request.messages[1].content, new RegExp(f.topic, "i"));
      if (calls === 1) {
        assert.match(request.messages[0].content, /Do NOT count syllables/);
        assert.match(request.messages[1].content, /Populate these arrays/);
      }
      if (calls === 3) {
        const shape = JSON.parse(request.messages[1].content.split("do not add keys: ")[1]);
        const expected = assessHaikuMeter(f.draft).rows.flatMap((row,index)=>row.matches&&row.confident?[]:[`L${index+1}`]);
        assert.deepEqual(Object.keys(shape.alts),expected);
      }
      if (calls === 3) {
        assert.match(request.messages[1].content, /Required keys/);
      }
      const value = [{lines:f.draft}, {alts:Object.fromEntries(f.wholeOptions.map((v,index)=>[`L${index+1}`,v]))}, {alts:Object.fromEntries(f.slots.flatMap((v,index)=>v?[[`L${index+1}`,[f.poem[index]+" [today]"]]]:[]))}][calls-1];
      return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(value)}}]})};
    };
    try {
      assert.equal(assessHaikuMeter(f.draft).verified, false);
      const response = await invoke({feature:"haiku",pet:f.pet,topic:f.topic,mood:"zen",variation:0});
      assert.equal(response.code,200);
      assert.equal(calls,3);
      assert.deepEqual(response.payload.lines,f.poem);
      assert.deepEqual(response.payload.counts,[5,7,5]);
      assert.equal(assessHaikuMeter(response.payload.lines).verified,true);
      assert.equal(response.payload.revised,true);
    } finally {
      if(key===undefined) delete process.env.VENICE_API_KEY; else process.env.VENICE_API_KEY=key;
      globalThis.fetch=originalFetch;
    }
  });
}

test("an unrepairable proposal neither mixes whole poems nor becomes a verified stock fallback", async () => {
  const key = process.env.VENICE_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.VENICE_API_KEY = "test-key-do-not-deploy";
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    const value = [
      {poems:[{lines:["Rain drums on the roof","A cloud","A wet step"]},
        {lines:["One wet roof","The tin roof hums an old song","I smell a drop"]}]},
      {lineOptions:[[],["Clouds","Clouds and rain"],["Roofs"]]},
      {lineSlots:[null,[["A"],["3 clouds","rzrp"]],[["<b> A roof"],["a drop"]]]}
    ][calls-1];
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(value)}}]})};
  };
  try {
    const response = await invoke({feature:"haiku",topic:"Rain on a tin roof",mood:"zen",variation:0});
    assert.equal(calls,3);
    assert.equal(response.code,503);
    assert.equal(response.payload.lines,undefined);
    assert.equal(response.payload.error,"invalid_metre");
  } finally {
    if(key===undefined)delete process.env.VENICE_API_KEY;else process.env.VENICE_API_KEY=key;
    globalThis.fetch=originalFetch;
  }
});

test("deterministic scene composes provider fragments and requires topic anchors", async () => {
  const key = process.env.VENICE_API_KEY, originalFetch = globalThis.fetch;
  process.env.VENICE_API_KEY="test-key-do-not-deploy";
  let calls = 0;
  globalThis.fetch=async()=> {
    calls++;
    const value={scene:{
      image:["Cold rain"],move:["beats on tin"],place:["all night"],
      detail:["The tin roof"],stir:["hums an old song"],moment:["in the dark"],
      turn:["sleep through its show"],end:["all night"]
    }};
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(value)}}]})};
  };
  try {
    const result=await invoke({feature:"haiku",topic:"Rain on a tin roof",mood:"zen",variation:0});
    assert.equal(calls,1);
    assert.equal(result.code,200);
    assert.deepEqual(result.payload.lines,["Cold rain beats on tin","The tin roof hums an old song","I sleep through its show"]);
    assert.equal(assessHaikuMeter(result.payload.lines).verified,true);
    calls=0;
    const unrelated=await invoke({feature:"haiku",topic:"Snow falls on a red barn",mood:"zen",variation:0});
    assert.equal(unrelated.code,503);
    assert.equal(unrelated.payload.lines,undefined);
  } finally {
    if(key===undefined) delete process.env.VENICE_API_KEY; else process.env.VENICE_API_KEY=key;
    globalThis.fetch=originalFetch;
  }
});

test("two words from the detail cannot replace the main noun in a simple scene",async()=>{
 const key=process.env.VENICE_API_KEY, originalFetch=globalThis.fetch;
 process.env.VENICE_API_KEY="test-key-do-not-deploy";
 globalThis.fetch=async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({lines:[
   "The frozen pond shines","My nose finds the hidden path","Cheese waits on the plate"
 ]})}}]})});
 try {
   const result=await invoke({feature:"haiku",topic:"A red kite above a frozen pond",mood:"zen",variation:0});
   assert.equal(result.code,503);
   assert.equal(result.payload.lines,undefined);
 } finally{
   if(key===undefined)delete process.env.VENICE_API_KEY;else process.env.VENICE_API_KEY=key;
   globalThis.fetch=originalFetch;
 }
});

test("scene agreement rejects the three live grammatical regressions before checking metre",()=>{
 const regressions=[
   ["The pond","rise in the silence","The pond rises in the silence"],
   ["Stormy sky","patter","The stormy sky may patter"],
   ["The tin roof","sway in the dark","The tin roof sways in the dark"]
 ];
 for(const [subject,verb,expected] of regressions){
   const result=agreeScenePredicate(subject,verb);
   assert.equal([result?.subject,result?.predicate].join(" ").toLowerCase(),expected.toLowerCase());
 }
 assert.equal(agreeScenePredicate("These clouds","drifts").predicate,"drift");
 assert.equal(agreeScenePredicate("The child","tries").predicate,"tries");
 assert.equal(agreeScenePredicate("The child","try").predicate,"tries");
 assert.equal(agreeScenePredicate("The clouds","sway").predicate,"may sway");
 assert.equal(agreeScenePredicate("The rain","sway").predicate,"sways");
 assert.equal(agreeScenePredicate("I","sways",true).predicate,"sway");
 assert.equal(agreeScenePredicate("The kite","can rises").predicate,"can rise");
 assert.equal(agreeScenePredicate("I can","may sway",true),null);
 assert.equal(agreeScenePredicate("","may sway",true),null);
 assert.equal(agreeScenePredicate("The kite and the pond","sway"),null);
 assert.equal(agreeScenePredicate("The kite","not-a-verb"),null);
 assert.equal(agreeScenePredicate("The kite","zzrrps"),null);
});

test("a weak first scene gets one controlled new scene request",async()=>{
 const key=process.env.VENICE_API_KEY, originalFetch=globalThis.fetch;
 process.env.VENICE_API_KEY="test-key-do-not-deploy"; let calls=0, signal;
 globalThis.fetch=async(_url,options)=>{
   calls++;
   if(calls===1)signal=options.signal; else assert.equal(options.signal,signal);
   const req=JSON.parse(options.body);
   assert.match(req.messages[0].content,/Invent fresh English fragments/);
   if(calls===2)assert.match(req.messages[1].content,/Fill every requested field/);
   const scene=calls===1?{image:["Cold rain"],move:["beats"]}:{
     image:["Cold rain"],move:["beats on tin"],place:[],
     detail:["The tin roof"],stir:["hums an old song"],moment:[],
     turn:["sleep through its show"],end:[]
   };
   return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({scene})}}]})};
 };
 try {
   const result=await invoke({feature:"haiku",topic:"Rain on a tin roof",mood:"zen",variation:0});
   assert.equal(calls,2);
   assert.equal(result.code,200);
   assert.equal(assessHaikuMeter(result.payload.lines).verified,true);
 } finally {
   if(key===undefined)delete process.env.VENICE_API_KEY;else process.env.VENICE_API_KEY=key;
   globalThis.fetch=originalFetch;
 }
});
