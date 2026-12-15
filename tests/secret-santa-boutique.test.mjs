import test from "node:test";import assert from "node:assert/strict";import {selectGifts,giftLimit} from "../src/rosieGiftCatalog.js";
test("curated gift budget and category filters respect the exchange limit",()=>{assert.equal(giftLimit("$25"),25);assert.ok(selectGifts({budget:"$25"}).every(g=>g.price<=25));assert.equal(selectGifts({budget:"$25",min:50}).length,0);assert.ok(selectGifts({category:"Games"}).every(g=>g.category==="Games"));});
test("recipient wishlist ranking is local and puts relevant gifts first",()=>{assert.equal(selectGifts({wishes:[{title:"orchid plants"}]})[0].title,"LEGO Mini Orchid");});

import {mailConfigured, mailProvider, mailSender, sendSantaBatch} from "../api/_lib/secretSantaMail.js";

test("Resend takes precedence and does not silently use Gmail when misconfigured or rejected", async () => {
  const keys = ["RESEND_API_KEY","ROSIE_RESEND_FROM","ROSIE_GMAIL_ADDRESS","ROSIE_GMAIL_APP_PASSWORD"];
  const saved = Object.fromEntries(keys.map(k => [k,process.env[k]]));
  const fetchBefore = globalThis.fetch;
  const entry = {claim:"mock-claim",mail:{fromName:"Rosie's Secret Santa",to:"guest@example.invalid",subject:"Test",text:"Private test",html:"<p>Private test</p>"}};
  try {
    process.env.ROSIE_GMAIL_ADDRESS="legacy@example.invalid";
    process.env.ROSIE_GMAIL_APP_PASSWORD="mock-password";
    delete process.env.RESEND_API_KEY;
    delete process.env.ROSIE_RESEND_FROM;
    assert.equal(mailProvider(),"gmail");
    process.env.RESEND_API_KEY=" mock-key ";
    assert.equal(mailProvider(),"resend");
    assert.equal(mailConfigured(),false);
    await assert.rejects(sendSantaBatch([entry],()=>{}), /configuration is incomplete/);
    process.env.ROSIE_RESEND_FROM=" santa@example.invalid ";
    assert.equal(mailConfigured(),true);
    assert.equal(mailSender(),"santa@example.invalid");
    let requests=0;
    globalThis.fetch=async (url,opts)=>{
      requests++;
      assert.equal(url,"https://api.resend.com/emails");
      assert.equal(opts.headers.Authorization,"Bearer mock-key");
      assert.equal(opts.headers["Idempotency-Key"],"rosie-santa/mock-claim");
      assert.equal(JSON.parse(opts.body).from,"Rosie's Secret Santa <santa@example.invalid>");
      return requests===1 ? {ok:true,json:async()=>({id:"mock-message"})} : {ok:false,status:403};
    };
    const outcomes=[];
    await sendSantaBatch([entry],(_entry,ok,error)=>outcomes.push({ok,error}));
    await sendSantaBatch([entry],(_entry,ok,error)=>outcomes.push({ok,error}));
    assert.equal(requests,2);
    assert.equal(outcomes[0].ok,true);
    assert.equal(outcomes[1].ok,false);
    assert.match(outcomes[1].error.message,/403/);
  } finally {
    globalThis.fetch=fetchBefore;
    for(const key of keys) if(saved[key]===undefined) delete process.env[key]; else process.env[key]=saved[key];
  }
});
