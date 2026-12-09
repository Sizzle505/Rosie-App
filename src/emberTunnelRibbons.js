import { DRILL_WIDTH, DRILL_HEIGHT, tunnelCenter, tunnelRadius } from "./emberDrillEngine.js";

/**
 * Barkroot ORIGINAL #32 cut-face ribbons.
 * The two derived sprites are registered to the physics boundary at v=0:
 * world-space arc length -> texture U, outward surface normal -> texture V.
 * These are NOT the unmodified 2172x724 source panels, nor 480px mural strips.
 */
const SAMPLES = 10;
// Original source measures 120px high with a designed alpha fade at the outer edge.
// Preserve near-native aspect. Never stretch the 120px sprite into 390px cliffs.
export const EDGE_DEPTH = 120;
const U_SCALE = 0.94;
const LIMIT = 36000;
const ARC_STEP = 10;
const lit = image => Boolean(image?.complete && image.naturalWidth > 0);
const edgeY = (x, side) => tunnelCenter(x) + side * tunnelRadius(x);

export function sampleTunnelEdge(worldX, side) {
  const center = tunnelCenter(worldX);
  const radius = tunnelRadius(worldX);
  const y = center + side * radius;
  const eps = 2.5;
  const d0 = tunnelCenter(worldX + eps) + side * tunnelRadius(worldX + eps);
  const d1 = tunnelCenter(worldX - eps) + side * tunnelRadius(worldX - eps);
  const slope = (d0 - d1) / (2 * eps);
  const length = Math.hypot(1, slope);
  return {
    x: worldX, y,
    tangentX: 1 / length,
    tangentY: slope / length,
    normalX: -side * slope / length,
    normalY: side / length
  };
}

// Integrate once in world coordinates, not screen coordinates. UV phase is
// identical for the same cave rock on every scroll frame and every curve.
const arcTables = new Map();
function arcTable(side) {
  if (arcTables.has(side)) return arcTables.get(side);
  const n = Math.ceil(LIMIT / ARC_STEP);
  const values = new Float64Array(n + 1);
  let previous = edgeY(0, side);
  for (let i = 1; i <= n; i++) {
    const y = edgeY(i * ARC_STEP, side);
    values[i] = values[i - 1] + Math.hypot(ARC_STEP, y - previous);
    previous = y;
  }
  arcTables.set(side, values);
  return values;
}
function arc(world, side) {
  if (world < 0) return world * Math.hypot(1, sampleTunnelEdge(0, side).tangentY);
  const a = arcTable(side);
  const f = Math.min(a.length - 1, world / ARC_STEP);
  const i = Math.floor(f);
  return a[i] + (i < a.length - 1 ? (f - i) * (a[i + 1] - a[i]) : Math.max(0, world - LIMIT));
}

function paintRibbon(c, scroll, side, image, viewWidth=DRILL_WIDTH) {
  // `image` may be an array of same-format strips (Barkroot's terrain
  // variants): the strip then rotates by world arc length, one full
  // tile per variant, so a long route keeps changing its geology.
  const list=Array.isArray(image)?image.filter(lit):(lit(image)?[image]:[]);
  if (!list.length) return false;
  const tile = list[0].naturalWidth;
  const depth = EDGE_DEPTH;
  let y0 = edgeY(scroll - SAMPLES * 2, side);
  let u0 = arc(scroll - SAMPLES * 2, side) * U_SCALE;
  for (let x = -SAMPLES * 2; x < viewWidth + SAMPLES * 2; x += SAMPLES) {
    const xNext = Math.min(viewWidth + SAMPLES * 2, x + SAMPLES);
    const y1 = edgeY(scroll + xNext, side);
    const dx = xNext - x, dy = y1 - y0;
    const seg = Math.hypot(dx, dy);
    const tx = dx / seg, ty = dy / seg;
    const nx = -side * ty, ny = side * tx;
    const u1 = arc(scroll + xNext, side) * U_SCALE;
    const span = u1 - u0;
    // One affine transform per shared pair of vertices; slice only the
    // purpose-extracted, registered, SEAM-REPAIRED material (never scenery).
    c.save();
    c.transform(tx, ty, nx, ny, x, y0);
    let drawn = 0;
    while (drawn < span - 0.0001) {
      const globalU = u0 + drawn;
      const idx = Math.floor(globalU / tile);
      const img = list[((idx % list.length) + list.length) % list.length];
      const u = ((globalU % tile) + tile) % tile;
      const take = Math.min(span - drawn, tile - u);
      const at = seg * drawn / span;
      const width = seg * take / span;
      // Tiny coverage overlap avoids cracks between adjacent quads;
      // only into the previous solid rock, never into the flight lane.
      c.drawImage(img, u, 0, take, img.naturalHeight,
        at, 0, width + 0.65, depth);
      drawn += take;
    }
    c.restore();
    y0 = y1;
    u0 = u1;
  }
  return true;
}

// Ribbon art is stationary in world coordinates. Rasterize each short world
// tile once, then scroll that raster, instead of replaying ~150 transforms
// and image slices on every frame. Only cache the static geology, never the
// animated objects, effects, collision engine or vehicle.
const RIBBON_TILE=600;
const RIBBON_PAD=30;
const ribbonCaches=new WeakMap();
function paintCachedRibbons(c,scroll,top,floor){
  const target=c.canvas;
  if(!target?.classList?.contains("ember-canvas")||typeof document==="undefined")return false;
  const sources=[...(Array.isArray(top)?top:[top]),...(Array.isArray(floor)?floor:[floor])];
  let cache=ribbonCaches.get(target);
  if(!cache||cache.sources.length!==sources.length||cache.sources.some((img,i)=>img!==sources[i])){
    cache={sources,tiles:new Map()};ribbonCaches.set(target,cache);
  }
  const first=Math.floor(scroll/RIBBON_TILE),last=Math.floor((scroll+DRILL_WIDTH)/RIBBON_TILE);
  for(let i=first;i<=last;i++){
    if(cache.tiles.has(i))continue;
    const off=document.createElement("canvas");
    off.width=RIBBON_TILE+2*RIBBON_PAD;off.height=DRILL_HEIGHT;
    const ctx=off.getContext("2d");
    if(!ctx)return false;
    const start=i*RIBBON_TILE-RIBBON_PAD;
    paintRibbon(ctx,start,-1,top,off.width);
    paintRibbon(ctx,start,1,floor,off.width);
    cache.tiles.set(i,off);
  }
  for(const key of cache.tiles.keys()){
    if(key<first-1||key>last+1)cache.tiles.delete(key);
  }
  for(let i=first;i<=last;i++){
    const off=cache.tiles.get(i);
    c.drawImage(off,RIBBON_PAD,0,RIBBON_TILE,DRILL_HEIGHT,i*RIBBON_TILE-scroll,0,RIBBON_TILE,DRILL_HEIGHT);
  }
  return true;
}

// Rock mass below/above this 120px source is ALREADY present in the
// painterly cave background. Its alpha rolls off naturally from about row 85,
// reaching zero at row 120. Do not scale the source vertically or stack
// duplicate bands: doing so causes the photographed 390px "stalactite bars".
// Batch D: expedition stages 0-4 use their kingdom ribbon pair; Classic
// (stageIndex null) keeps the existing Barkroot pair and the natural-cave
// fallback. Stage 0 falls back to the existing pair if batch D is not loaded.
export function paintTunnelRibbons(c, s, assets) {
  let top,floor;
  if(Number.isInteger(s.stageIndex)&&s.stageIndex>=0&&s.stageIndex<=4){
    top=assets?.["bd:ribbon-top"];
    floor=assets?.["bd:ribbon-bottom"];
    if((!lit(top)||!lit(floor))&&s.stageIndex===0){
      top=assets?.edgeBarkrootTop;
      floor=assets?.edgeBarkrootBottom;
    }
    // Barkroot's variant strips rotate along the route (2026-11-25
    // remake): base strip first, then variants 02-05 by arc length.
    if(s.stageIndex===0&&lit(top)&&lit(floor)){
      const tops=[top],floors=[floor];
      for(const n of [2,3,4,5]){
        const t=assets?.["bd:ribbon-top-v"+n],f=assets?.["bd:ribbon-bottom-v"+n];
        if(lit(t)&&lit(f)) { tops.push(t); floors.push(f); }
      }
      if(tops.length>1){ top=tops; floor=floors; }
    }
  }else{
    top=assets?.edgeBarkrootTop;
    floor=assets?.edgeBarkrootBottom;
  }
  if (!lit(Array.isArray(top)?top[0]:top) || !lit(Array.isArray(floor)?floor[0]:floor)) return false;
  // Natural original rock texture smoothly fades into the cave painting.
  // No stretched or pasted-on ceiling/floor mural rectangles.
  if(!paintCachedRibbons(c,s.scroll,top,floor)){
    paintRibbon(c,s.scroll,-1,top);
    paintRibbon(c,s.scroll,+1,floor);
  }
  // A subtle interior shadow, NOT a bright painted route outline.
  for (const side of [-1, 1]) {
    c.save();
    c.beginPath();
    for (let x = -4; x < DRILL_WIDTH + 5; x += 8) {
      const y = edgeY(s.scroll + x, side);
      if (x === -4) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = "rgba(18, 10, 13, 0.11)";
    c.lineWidth = 7;
    c.stroke();
    c.restore();
  }
  return true;
}
