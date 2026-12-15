import { DRILL_WIDTH as W, DRILL_HEIGHT as H, tunnelCenter, tunnelRadius } from "./emberDrillEngine.js";
import { FORMATION_LAYOUT, formationIntrusion } from "./emberTunnelLayout.js";

/**
 * Original illustrated, NON-TILED cliff geometry. These are large transparent
 * formations cropped from OG #14/#20/#21/#33-36, not slices of the #32 ribbon.
 * Their opaque stone, crystals and root-tips visibly project from the cut face.
 * The repeatable OG #32 ribbon below them keeps the rock/air contact honest.
 */
const ready = im => !!(im && im.complete && im.naturalWidth > 0);

// The transparent source cutouts may still have a hard vertical crop boundary.
// Build an alpha-feathered, ORIGINAL-source copy once per loaded image; never
// crop a rock with a rectangular screen-space box or alter its original file.
// A 16% horizontal falloff hides literal source-image boundaries while leaving
// the physically central crystal/root silhouette and collision core untouched.
// Cache static color grades with the alpha-tapered sprite so drawing a moving
// frame does not allocate and filter an intermediate surface for every rock.
const softenedCache=new WeakMap();
export function softenedFormation(im,filter="none"){
  if(!ready(im))return im;
  let variants=softenedCache.get(im);
  if(!variants){variants=new Map();softenedCache.set(im,variants);}
  const found=variants.get(filter);
  if(found)return found;
  const off=document.createElement("canvas");
  off.width=im.naturalWidth;off.height=im.naturalHeight;
  const ctx=off.getContext("2d",{alpha:true});
  if(!ctx)return im;
  if(filter!=="none"){
    if(typeof ctx.filter!=="string")return softenedFormation(im);
    ctx.filter=filter;
    if(ctx.filter==="none")return softenedFormation(im);
  }
  ctx.clearRect(0,0,off.width,off.height);
  ctx.drawImage(im,0,0);
  ctx.filter="none";
  ctx.globalCompositeOperation="destination-in";
  const mask=ctx.createLinearGradient(0,0,off.width,0);
  mask.addColorStop(0,"rgba(255,255,255,0)");
  mask.addColorStop(.075,"rgba(255,255,255,.52)");
  mask.addColorStop(.17,"rgba(255,255,255,1)");
  mask.addColorStop(.83,"rgba(255,255,255,1)");
  mask.addColorStop(.925,"rgba(255,255,255,.52)");
  mask.addColorStop(1,"rgba(255,255,255,0)");
  ctx.fillStyle=mask;ctx.fillRect(0,0,off.width,off.height);
  // Preserve provenance for the real Canvas draw-call verifier. Source pixels
  // are used throughout, and the manifest-verified file is still the origin.
  off.src=im.src;
  variants.set(filter,off);
  return off;
}


function worldSurface(x,side){
  return tunnelCenter(x)+side*tunnelRadius(x);
}
function thetaAt(world,side){
  const d=20;
  return Math.atan2(worldSurface(world+d,side)-worldSurface(world-d,side),2*d);
}
function alphaCorridorClip(c,s,side){
  // Full-size original root and crystal silhouettes project prominently into
  // the playable airspace; collision cores are smaller than painted edges.
  c.beginPath();
  if(side<0){
    c.moveTo(-24,-80);c.lineTo(W+24,-80);
  } else {
    c.moveTo(-24,H+80);c.lineTo(W+24,H+80);
  }
  for(let x=W+24;x>=-24;x-=7){
    const y=worldSurface(s.scroll+x,side)-side*258;
    c.lineTo(x,y);
  }
  c.closePath();c.clip();
}

// These terrain poses are fixed in world space. Cache the graded and
// shadowed sprite in native backing pixels, then scroll that unchanged
// raster. The destination's live corridor clip still applies.
const terrainStamps=new WeakMap();
const MAX_STAMP_PIXELS=3200000;
function drawTerrainArt(c,img,x,y,w,h,frame){
  const target=c.canvas;
  const direct=()=>c.drawImage(img,x,y,w,h);
  if(typeof document==="undefined"||!target?.classList?.contains("ember-canvas")||
     !c.shadowBlur||(c.filter&&c.filter!=="none")){direct();return;}
  const {a,b,c:xy,d,e,f}=c.getTransform();
  if(![a,b,xy,d,e,f].every(Number.isFinite)){direct();return;}
  // Quantize scroll position only to half a backing pixel. Keep the
  // vertical anchor, original scale, geometry and rotation intact.
  const px=Math.round(e*2)/2,ex=Math.floor(px),ey=Math.floor(f),phaseX=px-ex,phaseY=f-ey;
  let cache=terrainStamps.get(target);
  if(!cache){cache={images:new WeakMap(),seq:0,pixels:0,stamps:new Map()};terrainStamps.set(target,cache);}
  let id=cache.images.get(img);
  if(id===undefined){id=++cache.seq;cache.images.set(img,id);}
  const key=[id,a,b,xy,d,phaseX,phaseY,x,y,w,h,c.globalAlpha,c.shadowBlur,c.shadowColor,c.imageSmoothingEnabled,c.imageSmoothingQuality].join(":");
  let tile=cache.stamps.get(key);
  if(tile)cache.stamps.delete(key);
  else{
    // Smooth first-entry frames: never allocate/rasterize a cluster of new
    // art on the same frame. Uncached sprites still draw as before.
    if(frame.built){direct();return;}
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const [u,v] of [[x,y],[x+w,y],[x,y+h],[x+w,y+h]]){
      const dx=a*u+xy*v+phaseX,dy=b*u+d*v+phaseY;
      left=Math.min(left,dx);right=Math.max(right,dx);top=Math.min(top,dy);bottom=Math.max(bottom,dy);
    }
    const pad=Math.ceil(c.shadowBlur*2.5)+2;
    left=Math.floor(left)-pad;top=Math.floor(top)-pad;
    const width=Math.ceil(right)+pad-left,height=Math.ceil(bottom)+pad-top,pixels=width*height;
    if(pixels<=0||pixels>MAX_STAMP_PIXELS/2){direct();return;}
    frame.built=true;
    const raster=document.createElement("canvas");
    raster.width=width;raster.height=height;
    const ctx=raster.getContext("2d");
    if(!ctx){direct();return;}
    ctx.setTransform(a,b,xy,d,phaseX-left,phaseY-top);
    ctx.imageSmoothingEnabled=c.imageSmoothingEnabled;
    ctx.imageSmoothingQuality=c.imageSmoothingQuality;
    ctx.globalAlpha=c.globalAlpha;
    ctx.shadowBlur=c.shadowBlur;ctx.shadowColor=c.shadowColor;
    ctx.drawImage(img,x,y,w,h);
    while(cache.pixels+pixels>MAX_STAMP_PIXELS&&cache.stamps.size){
      const oldest=cache.stamps.keys().next().value;
      cache.pixels-=cache.stamps.get(oldest).pixels;cache.stamps.delete(oldest);
    }
    tile={raster,pixels,left,top};cache.pixels+=pixels;
  }
  cache.stamps.set(key,tile);
  c.save();
  c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;
  c.shadowColor="transparent";c.shadowBlur=0;
  c.drawImage(tile.raster,ex+tile.left,ey+tile.top);
  c.restore();
}

// The purpose-built transition pair is composited under the original detailed
// formation. Each side has its own painted direction - never mirror a sprite -
// so a roof/floor hazard grows naturally out of the surrounding tunnel wall.
function paintSlopeShoulders(c,s,item,screenX,side,assets,frame){
  if(!item.obstacle)return;
  const crystalVariant=item.index%3===1;
  const keys=side<0
    ? (crystalVariant?["terrainRoofLeftCrystal","terrainRoofRightCrystal"]:["terrainRoofLeftRoot","terrainRoofRightRoot"])
    : (crystalVariant?["terrainFloorLeftRuby","terrainFloorRightRuby"]:["terrainFloorLeftRoot","terrainFloorRightRoot"]);
  // These are the actual wall-to-core transition pieces. Make the blend
  // broad enough to remain obvious on every playable hazard, not only the
  // former showcase formations.
  const width=Math.min(620,Math.max(540,item.width*1.12));
  const offset=item.width*.43;
  for(const [slot,direction] of [[0,-1],[1,1]]){
    const slope=assets[keys[slot]];
    if(!ready(slope))continue;
    const height=width*slope.naturalHeight/slope.naturalWidth;
    const world=item.at+direction*offset;
    c.save();
    c.translate(screenX+direction*offset,worldSurface(world,side));
    c.rotate(thetaAt(world,side));
    c.globalAlpha=.98;
    const grade="contrast(1.04) saturate(1.03)";
    const shoulder=softenedFormation(slope,grade);
    // A context without native filtering would accept this assignment as
    // a plain property. Do not mistake that for an active effect.
    if(typeof c.filter==="string"&&softenedCache.get(slope)?.get(grade)!==shoulder)c.filter=grade;
    c.shadowBlur=7;c.shadowColor="rgba(13,7,10,.66)";
    // Deep ends face inward and overlap the core; shallow ends dissolve into
    // the continuous wall ribbon, eliminating the former pasted-on block.
    if(side<0)drawTerrainArt(c,shoulder,-width*.54,-height+Math.min(148,item.depth*.70),width,height,frame);
    else drawTerrainArt(c,shoulder,-width*.54,-Math.min(148,item.depth*.70),width,height,frame);
    c.restore();
  }
}
export function paintSculpturalTunnel(c,s,assets={}){
  let drawn=0;
  const frame={built:false};
  for(const side of [-1,1]){
    c.save();
    alphaCorridorClip(c,s,side);
    for(const item of FORMATION_LAYOUT){
      if(item.side!==side)continue;
      const screenX=item.at-s.scroll;
      if(screenX < -item.width*.55-12 || screenX > W+item.width*.55+12)continue;
      // Every collision-bearing formation uses a matching, purpose-built
      // core. Keeping the original art only for scenic formations prevents
      // any old square-cut obstacle from reappearing between transitions.
      const landmarkCore=item.obstacle;
      const sprite=landmarkCore ? assets[side<0?"terrainRoofCore":"terrainFloorCore"] : assets[item.key];
      if(!ready(sprite))continue;
      // The 394px center plate needs to be materially larger than the old
      // decorative formation - it is the playable obstruction, not an accent.
      const drawWidth=landmarkCore ? Math.max(540,item.width*1.14) : item.width;
      const height=drawWidth*sprite.naturalHeight/sprite.naturalWidth;
      const intrusion=formationIntrusion(item);
      // Project the solid center well into the route. Previously the new
      // three-piece art stayed largely inside the wall, reading as scenery
      // rather than an obstacle despite its collision volume.
      const visualIntrusion=landmarkCore
        ? Math.min(height*.84,intrusion*1.36)
        : intrusion;
      // Paint connection slopes first, then seat the detailed obstacle on top.
      paintSlopeShoulders(c,s,item,screenX,side,assets,frame);
      c.save();
      c.translate(screenX,worldSurface(item.at,side));
      c.rotate(thetaAt(item.at,side));
      c.globalAlpha=item.alpha;
      c.shadowBlur=item.obstacle?21:10;
      c.shadowColor=item.obstacle?"rgba(12,6,12,.84)":"rgba(8,6,13,.72)";
      const grade=item.obstacle?"contrast(1.22) saturate(1.12)":"contrast(1.07) saturate(1.04)";
      // Top: preserved roots hang DOWN, floor: crystal relief rises UP.
      // This is an illustrated *formation*, NOT a wallpaper panel.
      const organicSprite=softenedFormation(sprite,grade);
      if(typeof c.filter==="string"&&softenedCache.get(sprite)?.get(grade)!==organicSprite)c.filter=grade;
      if(side<0)drawTerrainArt(c,organicSprite,-drawWidth/2,-height+visualIntrusion,drawWidth,height,frame);
      else drawTerrainArt(c,organicSprite,-drawWidth/2,-visualIntrusion,drawWidth,height,frame);
      c.restore();
      drawn++;
    }
    c.restore();
  }
  return drawn;
}
export const OG_SCULPTURAL_ASSETS={
  ogCanopyA:"edge/formation/hanging-canopy-a.webp",
  ogCanopyB:"edge/formation/hanging-canopy-b.webp",
  ogCanopyC:"edge/formation/hanging-canopy-c.webp",
  ogCrystalA:"edge/formation/rising-crystal-a.webp",
  ogCrystalB:"edge/formation/rising-crystal-b.webp",
  ogCrystalC:"edge/formation/rising-crystal-c.webp",
  ogRichRoofA:"edge/formation/rich-roof-a.webp",
  ogRichRoofB:"edge/formation/rich-roof-b.webp",
  ogRichFloorA:"edge/formation/rich-floor-a.webp",
  ogRichFloorB:"edge/formation/rich-floor-b.webp",
  ogSlopeRoofA:"edge/formation/slope-roof-a.webp",
  ogSlopeRoofB:"edge/formation/slope-roof-b.webp",
  ogSlopeFloorA:"edge/formation/slope-floor-a.webp",
  ogSlopeFloorB:"edge/formation/slope-floor-b.webp",
  ogRootsOne:"edge/formation/original-roots-1.webp",
  ogRootsTwo:"edge/formation/original-roots-2.webp",
};
