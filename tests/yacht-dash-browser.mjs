// Current Captain smoke suite: five Yacht chapters, real touch/keyboard and
// a standard mapped virtual controller in Chromium. No test modifies game state.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {chromium} from "playwright";
const address=process.env.YACHT_TEST_URL||"http://127.0.0.1:4173/#captain";
const folder="artifacts/yacht-dash-qa";
await mkdir(folder,{recursive:true});
const browser=await chromium.launch({headless:true});
const results=[];
const visible=(loc,timeout=15000)=>loc.waitFor({state:"visible",timeout});
const brief=page=>page.locator("dialog[data-captain-briefing][open]");
const launchYacht=page=>page.locator(".captain-fs-yacht .yacht-cast-off");
const yacht=page=>page.locator(".captain-fs-yacht");
const tunnel=page=>page.locator(".ember-suite");
async function enter(page){
 await page.goto(address,{waitUntil:"domcontentloaded"});
 await page.locator(".loading-screen-hidden").waitFor({state:"attached",timeout:25000});
 await visible(yacht(page).locator(".yacht-chapter-picker button").first());
}
async function fps(target,game,mobile){
 const result=await target.evaluate(()=>new Promise(resolve=>{
   const frames=[];let last,requestId;const start=performance.now();
   function step(t){if(last!==undefined)frames.push(t-last);last=t;
     if(performance.now()-start>=2500){const mean=frames.reduce((a,b)=>a+b,0)/frames.length;const worst=[...frames].sort((a,b)=>b-a).slice(0,Math.max(1,Math.ceil(frames.length*.01)));const low=worst.reduce((a,b)=>a+b,0)/worst.length;resolve({fps:Math.round(1000/mean*10)/10,low1:Math.round(1000/low*10)/10,frames:frames.length});}
     else requestId=requestAnimationFrame(step);}
   requestId=requestAnimationFrame(step);
 }));
 assert.ok(result.frames>2,"Game must keep rendering");
 results.push({game,mobile,...result});console.log("CAPTAIN_FPS",JSON.stringify(results.at(-1)));
}
async function connect(context){
 await context.addInitScript(()=>{
   if(window===window.top)window.__captainTestPad={axes:[0,0,0,0],indices:[]};
   Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>{
     const pad=window.top.__captainTestPad;if(!pad)return [];
     return [{index:0,connected:true,mapping:"standard",axes:pad.axes,buttons:Array.from({length:17},(_,i)=>({pressed:pad.indices.includes(i),value:pad.indices.includes(i)?1:0}))}];
   }});
   try{localStorage.setItem("rosieTunnelOpeningSeen20261123V2","1");}catch{}
 });
}
async function pad(page,indices=[],axes=[0,0,0,0],ms=240){
 await page.evaluate(({indices,axes})=>Object.assign(window.__captainTestPad,{indices,axes}),{indices,axes});
 await page.waitForTimeout(ms);
 await page.evaluate(()=>Object.assign(window.__captainTestPad,{indices:[],axes:[0,0,0,0]}));
 await page.waitForTimeout(180);
}
async function phone(){
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"});
 try{
  const page=await context.newPage();await enter(page);
  const frame=yacht(page),picker=frame.locator(".yacht-chapter-picker button");
  assert.equal(await picker.count(),5,"All five voyages must appear");
  for(const button of await picker.all())assert.ok(await button.isEnabled());
  await picker.nth(1).tap();await launchYacht(page).tap();
  await visible(brief(page));
  const image=brief(page).locator("img");await image.evaluate(el=>el.decode());
  assert.match(await image.evaluate(el=>el.currentSrc),/yacht-iphone\.webp/);
  await page.screenshot({path:folder+"/iphone-briefing.png"});
  await brief(page).locator("button").tap();
  await visible(frame.locator(".yacht-course.is-underway"));
  await visible(frame.locator(".yacht-voyage-progress"));
  const rect=await frame.boundingBox();assert.ok(rect.height>=820&&rect.width>=380,"Yacht must fill phone viewport");
  const lanes=frame.locator(".yacht-lane-forecast button");assert.equal(await lanes.count(),3);
  await lanes.nth(0).tap();await visible(frame.locator(".captain-yacht.lane-0"));
  await lanes.nth(2).tap();await visible(frame.locator(".captain-yacht.lane-2"));
  const cargo=frame.locator(".sea-pickup").first();await visible(cargo,9500);
  await fps(page,"Yacht Dash",true);
  await page.screenshot({path:folder+"/iphone-underway.png"});
  await frame.locator("button[aria-label=\"Pause Yacht Dash\"]:visible").first().tap();
  const menu=frame.locator(".captain-pause-menu");await visible(menu);
  await menu.getByRole("button",{name:"LEVEL SELECT"}).tap();
  await visible(frame.locator(".yacht-chapter-picker button").first());
 }finally{await context.close();}
}
async function desktop(){
 const context=await browser.newContext({viewport:{width:1440,height:900}});await connect(context);
 try{
  const page=await context.newPage();await enter(page);
  const frame=yacht(page),picker=frame.locator(".yacht-chapter-picker button");
  await picker.first().focus();
  await page.waitForSelector(".captain-game-page[data-gamepad=connected]");
  await pad(page,[15]);assert.equal(await picker.nth(1).getAttribute("aria-pressed"),"true","D-pad selects next voyage");
  await pad(page,[0]);await visible(brief(page));
  await page.locator("dialog[data-gamepad=connected]").waitFor();
  await pad(page,[3]);await visible(frame.locator(".yacht-course.is-underway"));
  await pad(page,[],[-1,0,0,0]);await visible(frame.locator(".captain-yacht.lane-0"));
  await pad(page,[9]);let menu=frame.locator(".captain-pause-menu");await visible(menu);
  await pad(page,[],[0,0,1,0]);assert.equal(await page.evaluate(()=>document.activeElement.textContent),"RETRY");
  await pad(page,[3]);await visible(frame.locator(".yacht-course.is-underway"));await menu.waitFor({state:"hidden"});
  await fps(page,"Yacht Dash",false);
  await pad(page,[9]);await visible(menu);
  await pad(page,[8]);await visible(picker.first());
  await picker.nth(4).click();await pad(page,[0]);await visible(brief(page));
  await page.locator("dialog[data-gamepad=connected]").waitFor();
  await pad(page,[9]);await visible(frame.locator(".yacht-arena-rosie"));
  await fps(page,"Kuroi",false);
  await pad(page,[9]);await visible(menu);await pad(page,[1]);await visible(picker.first());
  // Fresh page clears prior cabinet/fullscreen ownership.
  await page.goto("about:blank");await enter(page);
  const drill=tunnel(page);
  const intro=drill.locator(".ember-desktop-intro");
  await intro.scrollIntoViewIfNeeded();await visible(intro);
  const introArt=intro.locator("img");await introArt.evaluate(el=>el.decode());
  assert.match(await introArt.evaluate(el=>el.currentSrc),/tunnel-desktop\.webp$/);
  assert.ok(await introArt.evaluate(el=>el.naturalWidth>el.naturalHeight),"Desktop introduction must use landscape art");
  await page.screenshot({path:folder+"/desktop-tunnel-opening.png"});
  await intro.getByRole("button",{name:"BEGIN MISSION"}).focus();
  await page.waitForSelector(".ember-suite[data-gamepad=connected]");
  await pad(page,[0]);await visible(drill.getByRole("button",{name:"Pause run"}));
  assert.equal(await brief(page).count(),0,"Desktop intro must not repeat the briefing");
  await fps(page,"Tunnel Drill",false);
  await pad(page,[9]);menu=drill.locator(".captain-pause-menu");await visible(menu);
  await pad(page,[5]);assert.equal(await page.evaluate(()=>document.activeElement.textContent),"RETRY");
  await pad(page,[0]);await menu.waitFor({state:"hidden"});
  await pad(page,[9]);await visible(menu);await pad(page,[1]);await visible(drill.locator(".ember-expedition-launch"));
  await page.goto("about:blank");await enter(page);
  const iframe=page.locator('iframe[title*="Cosmic Odyssey"]');await iframe.scrollIntoViewIfNeeded();
  const cosmic=await (await iframe.elementHandle()).contentFrame();await cosmic.locator("#start").focus();
  await cosmic.locator("#cosmic-app[data-gamepad=connected]").waitFor();
  await pad(page,[0]);await visible(brief(page));await page.locator("dialog[data-gamepad=connected]").waitFor();
  await pad(page,[3]);await cosmic.locator("#veil.hidden").waitFor({state:"attached"});
  await fps(cosmic,"Cosmic Odyssey",false);
  await pad(page,[9]);await visible(cosmic.locator("#cosmic-pause-menu"));
  await pad(page,[],[0,0,0,1]);assert.equal(await cosmic.evaluate(()=>document.activeElement.id),"pause-retry");
  await pad(page,[3]);await cosmic.locator("#veil.hidden").waitFor({state:"attached"});
  await pad(page,[9]);await visible(cosmic.locator("#cosmic-pause-menu"));await pad(page,[8]);
  await visible(cosmic.locator("#mission-launcher"));const stage=cosmic.locator("#stage-select");let current=Number(await stage.inputValue());
  await pad(page,[15]);assert.equal(Number(await stage.inputValue()),Math.min(10,current+1));
  console.log("CAPTAIN_REMOTE_SMOKE",JSON.stringify({briefings:true,yacht:true,kuroi:true,tunnel:true,cosmic:true,menu:true}));
 }finally{await context.close();}
}
async function desktopLayouts(){
 const root=address.split("#")[0];
 for(const [width,height] of [[1366,768],[1920,1080],[2560,1080]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce"});
  try{
   const page=await context.newPage();
   for(const route of ["fortune","cheese"]){
    await page.goto(root+"#"+route,{waitUntil:"domcontentloaded"});
    await page.locator(".loading-screen-hidden").waitFor({state:"attached",timeout:25000});
    const selectors=route==="fortune"?[".machine",".question-card",".bottom-omens"]:[".cheese-left-rail",".cheese-game-frame",".cheese-examiner-rail",".reaction-copy",".rosie-reaction-portrait"];
    for(const selector of selectors)await visible(page.locator(selector).first());
    await page.evaluate(()=>document.fonts.ready);
    const layout=await page.evaluate(selectors=>{
      const box=(e)=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,position:getComputedStyle(e).position}};
      return {panels:selectors.map(sel=>box(document.querySelector(sel))),cards:[...document.querySelectorAll(".cheese-card")].map(box),overflow:document.documentElement.scrollWidth-innerWidth};
    },selectors);
    console.log("DESKTOP_PAGE_LAYOUT",JSON.stringify({route,width,height,...layout}));
    await page.screenshot({path:folder+"/"+route+"-"+width+"x"+height+".png",animations:"disabled",fullPage:true});
    const [left,center,right]=layout.panels;
    assert.ok(layout.overflow<=3,route+" must not horizontally overflow");
    assert.ok(layout.panels.every(p=>p.x>=-1&&p.right<=width+1),route+" panels must stay within viewport");
    assert.ok(Math.abs(left.y-center.y)<=8,route+" primary panels must align at the top");
    assert.ok(left.right<=center.x+1,route+" left and center panels overlap");
    assert.notEqual(left.position,"fixed");assert.notEqual(center.position,"fixed");
    if(route==="fortune"){
     assert.ok(right.y>=left.bottom-1,"Omens must be below the cabinet");
     assert.ok(Math.abs(right.x-left.x)<4&&Math.abs(right.w-left.w)<4,"Omens must align with the cabinet");
    }else{
     assert.ok(center.right<=right.x+1,"Cheese columns overlap");
     assert.ok(Math.abs(right.y-center.y)<=8,"Examiner must align with the board");
     assert.equal(layout.cards.length,16);
     assert.ok(layout.cards.every(p=>Math.abs(p.w-p.h)<3),"All 16 cards must stay square");
     assert.ok(layout.cards.every(p=>p.bottom<=height+3),"All 16 cards must fit within standard desktop viewport");
     const copy=layout.panels[3],portrait=layout.panels[4];
     assert.ok(copy.y>=portrait.bottom-1&&copy.bottom<=right.bottom+2,"Examiner reaction copy must fit beneath portrait");
     assert.ok(copy.bottom<=height+3,"Examiner reaction copy must remain visible without scrolling at standard desktop sizes");
    }
   }
  }finally{await context.close()}
 }
}
try{await desktopLayouts();await phone();await desktop();}finally{await browser.close();await writeFile(folder+"/frame-rate.json",JSON.stringify(results,null,2));}

