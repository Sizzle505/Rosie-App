import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium, webkit} from 'playwright';
const out='artifacts/desktop-art-composition';
await mkdir(out,{recursive:true});
const url=process.env.ROSIE_QA_URL||'http://127.0.0.1:4173';
for (const [name,engine] of [['chromium',chromium],['webkit',webkit]]) {
 const browser=await engine.launch({headless:true});
 try {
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
