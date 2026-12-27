import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium, webkit} from 'playwright';
const out='artifacts/desktop-art-composition';
await mkdir(out,{recursive:true});
const url=process.env.ROSIE_QA_URL||'http://127.0.0.1:4173';
for (const [name,engine] of [['chromium',chromium],['webkit',webkit]]) {
 const browser=await engine.launch({headless:true});
 try {
  // A static reduced-motion screenshot missed the real Safari failure. Exercise
  // normal animation, each whistle-triggered pose, mirrored orientation, and
  // the transient frames when an animation is replaced.
  const animated=await browser.newPage({viewport:{width:1536,height:880},reducedMotion:'no-preference'});
  try {
   await animated.goto(url+'/#fortune',{waitUntil:'domcontentloaded'});
   await animated.locator('.loading-screen-hidden').waitFor({state:'attached',timeout:25000});
   const sprite=animated.locator('.fortune-scene-rosie');
   await sprite.waitFor({state:'visible'});
   await sprite.evaluate(e=>e.decode());
   const expected=['rosie-oracle','rosie-mysterious','rosie-mysterious','rosie-wise','rosie-curious','rosie-knowing','rosie-revelation'];
   const history=[];
   const monitor=duration=>animated.evaluate(duration=>new Promise(resolve=>{
    const start=performance.now(),samples=[];
    const step=()=>{
     const scene=document.querySelector('.fortune-layer-scene').getBoundingClientRect();
     const rosie=document.querySelector('.fortune-scene-rosie');
     const r=rosie.getBoundingClientRect(),b=document.querySelector('.fortune-scene-ball').getBoundingClientRect();
     samples.push({x:Math.abs(r.x+r.width/2-(scene.x+scene.width/2)),ballX:Math.abs(r.x+r.width/2-(b.x+b.width/2)),top:r.top-scene.top,bottom:scene.bottom-r.bottom,src:rosie.getAttribute('src'),mirror:rosie.classList.contains('faces-right')});
     if(performance.now()-start<duration)requestAnimationFrame(step);else resolve(samples);
    };step();
   }),duration);
   for(let i=0;i<expected.length;i++){
    // WebKit serializes the page promise and subsequent click, unlike
    // Chromium. Start the monitor after the real click has returned so the
    // transition is sampled rather than the preceding pose.
    if(i>0)await animated.getByRole('button',{name:'Whistle for another Madame Rosie pose'}).click();
    const samples=await monitor(i===0?4900:1800);
    await animated.waitForFunction(({image,mirrored})=>{
     const e=document.querySelector('.fortune-scene-rosie');
     return e?.getAttribute('src').endsWith('/'+image+'.webp') && e.classList.contains('faces-right')===mirrored && !e.classList.contains('is-turning');
    },{image:expected[i],mirrored:i===2},{timeout:8000});
    await sprite.evaluate(e=>e.decode());
    samples.push(...await monitor(200));
    const last=samples.at(-1);
    assert(last.src.endsWith('/'+expected[i]+'.webp'),name+' wrong pose '+i+' '+last.src);
    assert.equal(last.mirror,i===2,name+' mirrored pose mismatch');
    assert(samples.every(v=>v.x<18 && v.ballX<18 && v.top>=-2 && v.bottom>=-2),name+' pose lost registration during animation '+i+' '+JSON.stringify(samples.find(v=>v.x>=18||v.ballX>=18||v.top< -2||v.bottom< -2)));
    history.push({pose:expected[i],mirror:last.mirror,maxHorizontalDrift:Math.max(...samples.map(v=>v.x)),minHeadroom:Math.min(...samples.map(v=>v.top))});
    await animated.screenshot({path:out+'/'+name+'-fortune-pose-'+i+'.png'});
   }
   console.log('FORTUNE_ALL_POSES',name,JSON.stringify(history));
  }finally{await animated.close();}

  for(const [width,height] of [[1366,768],[1536,880],[1920,1080],[2560,1080]]) {
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
   try {
    for(const route of ['fortune','cheese']) {
     await page.goto(url+'/#'+route,{waitUntil:'domcontentloaded'});
     const main=page.locator(route==='fortune'?'.fortune-layer-scene':'.rosie-reaction-portrait');
     await main.waitFor({state:'visible',timeout:25000});
     await page.locator('.loading-screen-hidden').waitFor({state:'attached',timeout:25000});
     await page.evaluate(()=>document.fonts.ready);
     await main.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
     const data=await page.evaluate(route=>{
      const box=sel=>{const e=document.querySelector(sel),b=e.getBoundingClientRect(),s=getComputedStyle(e);return{x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom,fit:s.objectFit,natural:[e.naturalWidth,e.naturalHeight]}};
      return route==='fortune'?{sign:box('.sign'),stage:box('.stage'),rosie:box('.fortune-scene-rosie'),ball:box('.fortune-scene-ball'),cabinet:box('.machine'),omens:box('.bottom-omens'),petition:box('.question-card')}:{board:box('.cheese-game-frame'),examiner:box('.cheese-examiner-rail'),portrait:box('.rosie-reaction-portrait'),image:box('.rosie-reaction-portrait img'),copy:box('.reaction-copy'),cards:[...document.querySelectorAll('.cheese-card')].map(e=>{const b=e.getBoundingClientRect();return {w:b.width,h:b.height,bottom:b.bottom}})};
     },route);
     const label=name+' '+width+'x'+height+' '+route;
     console.log('ART_COMPOSITION',label,JSON.stringify(data));
     await page.screenshot({path:out+'/'+label.replaceAll(' ','-')+'.png',animations:'disabled'});
     if(route==='fortune'){
      const {sign,stage,rosie,ball,cabinet,omens,petition}=data;
      assert(sign.bottom<=stage.y-3,label+' title overlaps the stage');
      assert(rosie.y>=stage.y+5 && rosie.bottom<=stage.bottom-2,label+' Rosie clipping / missing headroom');
      assert(rosie.h>=stage.h*.85,label+' Rosie is too small');
      assert(ball.y>=rosie.y+rosie.h*.3 && ball.bottom<=stage.bottom-1,label+' crystal crowds face or clips floor');
      assert(ball.natural[0]>0 && rosie.natural[0]>0,label+' assets missing');
      assert(omens.y>=cabinet.bottom && cabinet.right<=petition.x,label+' cabinet or omens overlap');
      assert(omens.bottom<=height+5,label+' omens should fit desktop viewport');
     }else{
      const {board,examiner,portrait,image,copy,cards}=data;
      assert(examiner.x>=board.right,label+' rails overlap');
      assert(examiner.w>=Math.min(width*.27,435)-2,label+' reaction rail too narrow');
      assert(portrait.h>=Math.min(portrait.w*1.15,height-290)-2,label+' reaction art too short');
      assert.equal(image.fit,'cover',label+' image must fill frame without black bars');
      assert(image.natural[0]>0 && Math.abs(image.w-portrait.w)<4 && Math.abs(image.h-portrait.h)<4,label+' reaction painting not loaded or sized to fill');
      assert(copy.y>=portrait.bottom-2 && copy.bottom<=height+3,label+' reaction copy clipped');
      assert.equal(cards.length,16);
      assert(cards.every(c=>Math.abs(c.w-c.h)<3 && c.bottom<=height+3),label+' card grid cropped or distorted');
     }
    }
   } finally {await page.close();}
  }
 } finally {await browser.close();}
}
console.log('DESKTOP ART COMPOSITION PASSED IN CHROMIUM AND WEBKIT');
