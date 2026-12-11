/**
 * Scenic alpha layers registered to the ACTUAL tunnel ceiling/floor.
 *
 * 2026-10-14 integration fix: the source BG02/BG07 overlays were formerly
 * stretched full-height, forming horizontal rectangular "tape" bands across
 * the air corridor. The imported art stays intact; its presentation is now
 * tied to the geological boundaries with limited, tapered intrusion.
 */
import {tunnelCenter,tunnelRadius} from "./emberDrillEngine.js";

export const NEW_EMBER_BACKGROUND_ART=Object.freeze({
 bg01:"new-assets/background/bg01.webp",
 bg02:"new-assets/background/bg02.webp",
 bg03:"new-assets/background/bg03.webp",
 bg04:"new-assets/background/bg04.webp",
 bg05:"new-assets/background/bg05.webp",
 bg06:"new-assets/background/bg06.webp",
 bg07:"new-assets/background/bg07.webp",
 bg08:"new-assets/background/bg08.webp",
 bg09:"new-assets/background/bg09.webp",
 bg10:"new-assets/background/bg10.webp",
});
const layers=[
 {key:"bg02",start:0,end:37,speed:.15,alpha:.56,side:-1},
 {key:"bg07",start:37,end:58,speed:.11,alpha:.45,side:1},
 {key:"bg09",start:52,end:75,speed:.06,alpha:.25,side:0},
];
const ready=i=>Boolean(i?.complete&&i.naturalWidth>0&&i.naturalHeight>0);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)};
function surface(world,side){
 return tunnelCenter(world)+side*tunnelRadius(world);
}
// Clip near real rock face; preserve the original irregular illustrated alpha
// silhouette, and let the detailed continuous cave rim hide its attachment.
function clipNearFace(c,s,W,H,side,reach){
 c.beginPath();
 if(side<0){c.moveTo(-18,-30);c.lineTo(W+18,-30)}
 else {c.moveTo(-18,H+30);c.lineTo(W+18,H+30)}
 for(let x=W+18;x>=-18;x-=9)c.lineTo(x,surface(s.scroll+x,side)-side*reach);
 c.closePath();c.clip();
}
// Cache the exact source plate at the destination's backing-pixel density.
// Keep the original crop, alpha, face clipping and scrolling coordinates.
const parallaxCaches=new WeakMap();
function drawParallaxPlate(c,im,sx,sw,W,y,height,H,target=c.canvas){
 // Trim only rows outside the canvas. Preserve the same source-to-screen
 // mapping and leave a two-pixel guard for interpolation at the boundary.
 const top=Math.max(y,-2),bottom=Math.min(y+height,H+2);
 if(bottom<=top)return;
 const start=(top-y)/height,span=(bottom-top)/height;
 const draw=(image,x,w,rows)=>{
  c.drawImage(image,x,rows*start,w,rows*span,0,top,W,bottom-top);
 };
 if(typeof document==="undefined"||!target?.classList?.contains("ember-canvas")||!target.width||!target.height){
  draw(im,sx,sw,im.naturalHeight);return;
 }
 const iw=im.naturalWidth,ih=im.naturalHeight;
 const width=Math.min(iw,Math.ceil(target.width*iw/sw/64)*64);
 const h=Math.min(ih,Math.ceil(target.height*height/H/64)*64);
 if(width*h>3000000||(width>=iw&&h>=ih)){
  draw(im,sx,sw,ih);return;
 }
 let cache=parallaxCaches.get(target);
 if(!cache){cache=new Map();parallaxCaches.set(target,cache);}
 let item=cache.get(im);
 if(!item||item.width!==width||item.height!==h){
  if(item){item.retired=true;item.bitmap?.close();}
  const raster=document.createElement("canvas");raster.width=width;raster.height=h;
  const ctx=raster.getContext("2d");
  if(!ctx){draw(im,sx,sw,ih);return;}
  ctx.imageSmoothingQuality="high";ctx.drawImage(im,0,0,width,h);
  item={raster,width,height:h,bitmap:null,retired:false};
  // Snapshot the prepared, never-mutated overlay once. An immutable source
  // can be reused without synchronizing two Canvas2D backings each frame.
  // Draw from the same pixels while it resolves, or if unsupported.
  if(typeof createImageBitmap==="function"){
   const entry=item;
   createImageBitmap(raster).then(bitmap=>{
    if(entry.retired){bitmap.close();return;}
    entry.bitmap=bitmap;entry.raster=null;
   }).catch(()=>{});
  }
 }
 cache.delete(im);cache.set(im,item);
 while(cache.size>2){
  const key=cache.keys().next().value,old=cache.get(key);
  old.retired=true;old.bitmap?.close();cache.delete(key);
 }
 draw(item.bitmap||item.raster,sx*width/iw,sw*width/iw,h);
}
// Limit Mobile WebKit's clip-and-resample operation to a native-resolution
// band. The main surface gets one unclipped, pixel-aligned compositing blit.
const faceBands=new WeakMap();
function paintFaceBand(c,s,im,sx,sw,W,y,height,H,side,reach){
 const target=c.canvas;
 if(typeof window==="undefined"||window.innerWidth>759||window.innerWidth>window.innerHeight||
    !target?.classList?.contains("ember-canvas"))return false;
 if(window.__captainParallaxBandDisabled===true)return false;
 const t=c.getTransform();
 if(t.a<=0||t.d<=0||t.b||t.c||t.e||t.f)return false;
 const top=Math.max(0,Math.floor(y*t.d)-2);
 const bottom=Math.min(target.height,Math.ceil((y+height)*t.d)+2);
 if(bottom<=top)return true;
 let band=faceBands.get(target);
 if(!band){
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d");
  if(!ctx)return false;
  band={canvas,ctx};faceBands.set(target,band);
 }
 const {canvas,ctx}=band;
 // Band height is stable across scrolling; pad for fractional-pixel alignment.
 const rows=Math.min(target.height,Math.ceil(height*t.d)+6);
 if(canvas.width!==target.width)canvas.width=target.width;
 if(canvas.height!==rows)canvas.height=rows;
 ctx.setTransform(1,0,0,1,0,0);
 ctx.clearRect(0,0,canvas.width,canvas.height);
 ctx.save();
 ctx.imageSmoothingEnabled=c.imageSmoothingEnabled;
 ctx.imageSmoothingQuality=c.imageSmoothingQuality;
 ctx.setTransform(t.a,0,0,t.d,0,-top);
 clipNearFace(ctx,s,W,H,side,reach);
 drawParallaxPlate(ctx,im,sx,sw,W,y,height,H,target);
 ctx.restore();
 c.drawImage(canvas,0,0,canvas.width,bottom-top,0,top/t.d,canvas.width/t.a,(bottom-top)/t.d);
 if(window.__captainParallaxBandTracking===true)
  window.__captainParallaxBandReads=(window.__captainParallaxBandReads||0)+1;
 return true;
}
export function paintNewBackgroundParallax(c,s,assets,W,H){
 // 2026-11-25 feedback round: in world play each stage gets ONLY its
 // own world's overlay (Barkroot's hanging roots, Ruby's crystal
 // strips, the Treasury's golden shafts) for the whole run — the old
 // shared timeline windows dragged other worlds' layers across every
 // stage. Classic keeps the original progression.
 const STAGE_LAYERS=[
  [{key:"bg02",start:0,speed:.15,alpha:.56,side:-1}],
  [{key:"bg07",start:0,speed:.11,alpha:.45,side:1}],
  [],
  [],
  [{key:"bg09",start:0,speed:.06,alpha:.25,side:0}],
 ];
 const activeLayers=s.stageIndex===null||s.stageIndex===undefined
  ? layers
  : (STAGE_LAYERS[s.stageIndex]||[]).map(l=>({...l,end:s.duration||30}));
 for(const layer of activeLayers){
  if(s.time<layer.start||s.time>layer.end)continue;
  const im=assets?.[layer.key];if(!ready(im))continue;
  const sw=Math.min(im.naturalWidth,im.naturalHeight*W/H);
  const travel=Math.max(0,im.naturalWidth-sw);
  const u=s.scroll*layer.speed;
  const wrapped=travel?((u%(travel*2)+travel*2)%(travel*2)):0;
  const sx=travel?Math.min(wrapped,2*travel-wrapped):0;
  const opacity=layer.alpha*smooth((s.time-layer.start)/.85)*smooth((layer.end-s.time)/1.1);
  if(opacity<.004)continue;
  c.save();c.globalAlpha=opacity;
  if(layer.side===-1){
   // Align the layer's fade with the ceiling rather than the screen center.
   const top=surface(s.scroll+W*.5,-1)-116,height=335;
   if(!paintFaceBand(c,s,im,sx,sw,W,top,height,H,-1,58)){
    clipNearFace(c,s,W,H,-1,58);
    drawParallaxPlate(c,im,sx,sw,W,top,height,H);
   }
  }else if(layer.side===1){
   const top=surface(s.scroll+W*.5,1)-250,height=345;
   if(!paintFaceBand(c,s,im,sx,sw,W,top,height,H,1,64)){
    clipNearFace(c,s,W,H,1,64);
    drawParallaxPlate(c,im,sx,sw,W,top,height,H);
   }
  }else{
   // Temple dust and stone tracery sit far behind the game; the organic rim
   // occludes the overlay so no rectilinear wall can cross playable space.
   c.beginPath();
   for(let x=-16;x<=W+16;x+=9){
    const y=surface(s.scroll+x,-1)+12;
    if(x===-16)c.moveTo(x,y);else c.lineTo(x,y);
   }
   for(let x=W+16;x>=-16;x-=9)c.lineTo(x,surface(s.scroll+x,1)-12);
   c.closePath();c.clip();
   drawParallaxPlate(c,im,sx,sw,W,0,H,H);
  }
  c.restore();
 }
}
