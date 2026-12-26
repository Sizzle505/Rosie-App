import { FORMATION_LAYOUT, formationClearance, nearFormation } from "./emberTunnelLayout.js";
import {makeBreakables, drillBreakables} from "./emberBreakableTerrain.js";
import {makeCrystalShutters,updateCrystalShutters} from "./emberCrystalShutters.js";
import {getExpeditionStage,EXPEDITION_STAGE_SECONDS,openingGraceSeconds} from "./emberExpeditionStages.js";
import {makeExpeditionHazards,updateExpeditionHazards} from "./emberExpeditionHazards.js";
import {BOSS_INTRO_TIME,BOSS_TURBO_SECONDS,expeditionBossKind,startExpeditionBoss,updateExpeditionBoss,
  finishExpeditionBossStage,strikeBoss} from "./emberExpeditionBossStage.js";
import {bossSecondsUntilVulnerable} from "./emberBossEncounter.js";
// Deterministic, frame-rate-independent 75-second Ember Tunnel Drill course.
// All collision and scoring logic stays independent of React and rendering.
export const DRILL_WIDTH = 690;
export const DRILL_HEIGHT = 820;
export const DRILL_ANCHOR = 210;
// Source-image registration: the original front engine socket's axis is
// lower than the hull pivot. The entire 16-frame drill seats in that socket,
// with matching collision/FX at its actual (vehicle-local) rotating tip.
// Keep these two coordinates shared for every pitch and Turbo state.
export const DRILL_TIP_OFFSET = 154;
export const DRILL_TIP_VERTICAL_OFFSET = 35;
export function drillTipPosition(run) {
  const pitch = run.pitch || 0, co = Math.cos(pitch), si = Math.sin(pitch);
  return {
    x: DRILL_ANCHOR + (run.enterSlide || 0) + DRILL_TIP_OFFSET * co - DRILL_TIP_VERTICAL_OFFSET * si,
    y: run.y + DRILL_TIP_OFFSET * si + DRILL_TIP_VERTICAL_OFFSET * co
  };
}
export const RUN_DURATION = 75;
export const TURBO_DURATION = 4.8;
// Round 10b: once the route timer ends at an anchored exit gate, the
// run does not stop dead — she drives INTO the gate over this long
// (world frozen, drill slides/shrinks/fades into the opening) before
// the run is scored complete.
export const EXIT_ENTER_SECONDS = 1.15;

export function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
export function tunnelCenter(x) {
  return 402 + 113 * Math.sin(x / 720 + 0.12) + 48 * Math.sin(x / 1340 + 1.35);
}
export function tunnelRadius(x) {
  // Give the drill room to breathe. This is a true 10% expansion of the
  // playable corridor, not merely a visual crop change.
  return 256 + 13 * Math.sin(x / 1050 + 1.1);
}
// Reward trails describe the safe S-curve between alternating OG overhangs
// and crystal rises. Weighted overlap creates a smooth transition at the
// midpoint, instead of an abrupt lane flip between adjacent obstacles.
export function courseLaneOffset(worldX,fallback=0){
 let weighted=0,total=0;
 for(const rock of FORMATION_LAYOUT){
  if(!rock.obstacle)continue;
  const d=Math.abs(rock.at-worldX);
  if(d>620)continue;
  const w=(1-d/620)**2;
  weighted+=(-rock.side*112)*w;
  total+=w;
 }
 if(total<=0)return fallback;
 const blend=clamp(total*1.5,0,1);
 return fallback*(1-blend)+(weighted/total)*blend;
}
function randomGenerator(seed) {
  let value = seed >>> 0;
  return function () { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
}
export function makeCourse(seed = 1467) {
  const rand = randomGenerator(seed);
  const objects = [];
  let id = 0;
  // Curved, spaced, hand-constrained pickup chains rather than impossible random hazards.
  // Course length extended to 33600 (2026-11-25): the 30s Treasury route
  // now travels to ~31500, so the pickup field covers it with margin.
  for (let x = 900; x < 33600; x += 610) {
    const motif = Math.floor(x / 610) % 6;
    const offset = motif === 2 ? -60 : motif === 4 ? 62 : motif === 5 ? -30 : 20;
    // Small seed-specific pickup drift preserves curated safety while making replay courses distinct.
    const seedNudge = (rand() - .5) * 10;
    const kind = motif === 0 ? "bone" : motif === 3 ? "cheese" : "gem";
    // Six-pickup sweep gives each route a readable, rewarding line through
    // the danger instead of a static row of icons.
    for (let j = 0; j < 6; j++) {
      const pos = x + j * 62;
      const lane=courseLaneOffset(pos,offset);
      const arc=Math.sin(j / 5 * Math.PI) * (motif % 2 ? 48 : -48);
      const y = clamp(tunnelCenter(pos) + lane + arc + seedNudge, 95, 725);
      objects.push({ id: ++id, kind: j === 5 && motif === 3 ? "cache" : kind, x: pos, y, radius: 22, taken: false });
    }
    // Place obstacles after introductory stretch, avoiding the nearest pickup chains.
    if (x > 1900 && motif % 2 === 1) {
      const pos = x + 425;
      // Every third geological set ends in a recovery tunnel. This gives the
      // player time to re-center before the next deliberate obstacle pattern.
      const recoveryStretch = Math.floor((x - 1900) / 3050) % 3 === 2;
      // Sculpted original rocks replace nearby generic hazards, not stack
      // two untelegraphed collision volumes on the same screen.
      if (recoveryStretch || nearFormation(pos,300)) continue;
      const side = rand() < 0.5 ? -1 : 1;
      // Temple wheels are the recurring mechanical threat, bolted directly
      // to the roof/floor that launches them rather than floating mid-route.
      const wheel = motif === 1 || motif === 5;
      objects.push({ id: ++id, kind: wheel ? "spike" : "rock", x: pos,
        y: clamp(tunnelCenter(pos) + side * (wheel ? 126 : 112), 90, 720), radius: wheel ? 52 : 42, taken: false });
    }
  }
  // An early, visible temple wheel teaches the player that historic machinery
  // protrudes from the walls. It leaves the central route clear for new players.
  const firstWheelX=2280;
  objects.push({id:++id,kind:"spike",x:firstWheelX,
    y:tunnelCenter(firstWheelX)-tunnelRadius(firstWheelX)+52,
    radius:52,taken:false});
  return objects;
}
export function newRun(seed = 1467, stageIndex = null) {
  const stage=getExpeditionStage(stageIndex);
  const startX=stage?.startX||0;
  return { running: true, ended: false, time: 0, scroll: startX,
    stageIndex:stage?stageIndex:null, stageStartX:startX, duration:stage?(stage.duration||EXPEDITION_STAGE_SECONDS):RUN_DURATION,
    y: tunnelCenter(startX+DRILL_ANCHOR), pitch: 0,
    score: 0, hull: 5, charge: 0, boostTime: 0, combo: 0, lastCatch: -10,
    gems: 0, bones: 0, cheese: 0, passage: 1, hitCooldown: 0, shock: 0,
    boosts: 0, shards: 0, damageTaken: 0, cleanBonus: 0,
    objects: makeCourse(seed), breakables:makeBreakables(tunnelCenter,tunnelRadius), wallsBroken:0, secrets:0, relics:0,
    crystalShutters:makeCrystalShutters(), hazardsDodged:0,
    worldHazards:makeExpeditionHazards(stageIndex),worldObjective:false,
    boss:null,bossY:null,bossDefeated:false,bossAttackHitCycle:-1,
    bossSpawnedAt:null,bossRewards:[],
    // World-anchored exit gate, set once in the last seconds of a world
    // run. Null for Classic and for boss stages (the arena is the
    // finale there). enterTime/enterProgress/enterSlide drive the
    // round-10b drive-into-the-gate finish (see updateRun).
    exitGateX:null, enterTime:null, enterProgress:0, enterSlide:0,
    objectives:{barkroot:false,ruby:false}, objectiveBonus:0,
    formationHits: [], events: [], result: null, distance: 0 };
}
export function triggerTurbo(s) {
  if (!s.running || s.charge < 100 || s.boostTime > 0) return false;
  // Boss arenas: never silently waste a strike. A Turbo fired while the
  // guardian is warning more than one boost-duration from the next
  // recovery cannot reach the vulnerable window (the boost expires during
  // the warning), so refuse it and keep the charge — the caller shows the
  // "too early" notice. Firing during the attack or late warning still
  // works: the boost carries into the recovery that follows. The boost
  // is evaluated in ≤0.045s substeps, so a recovery that opens in the
  // last fraction of the boost can lapse before the hit check runs
  // (measured: a strike fired 0.70s before the recovery is allowed but
  // misses; 0.66s lands). The 0.12s margin makes an allowed strike always
  // overlap the recovery by a full substep.
  if (s.boss && !s.boss.defeated && bossSecondsUntilVulnerable(s.boss) > BOSS_TURBO_SECONDS - 0.12) return false;
  // One hit per recovery: a second press after a hit in the same recovery
  // used to drain the charge with no hit and no notice. Refuse it and
  // keep the charge — the caller says "already struck".
  if (s.boss && !s.boss.defeated && s.boss.phase === "recovery" && s.boss.hitThisRecovery) return false;
  // In boss arenas each press is a deliberate strike. The classic 4.8s
  // excavation shield would otherwise auto-hit several later recovery phases
  // from a single Turbo press.
  const hullBefore = s.hull;
  // A strike fired while the guardian is vulnerable and the auger is
  // aligned lands at click time, not on a later frame: the 0.72s boost is
  // evaluated in updateRun, and a strike fired in the last frame of
  // recovery could otherwise lapse before the hit check runs. The boost
  // visual still plays, and the boost-overlap path in updateExpeditionBoss
  // covers strikes fired during the attack or late warning. One hit per
  // recovery: strikeBoss refuses once hitThisRecovery is set.
  // The hull restore lives in strikeBoss now: a LANDED hit heals one
  // hull, a press that misses heals nothing. Classic (non-boss) Turbo
  // keeps its shipped per-press restore below.
  let struck = false;
  if (s.boss && !s.boss.defeated) {
    const tip = drillTipPosition(s);
    struck = strikeBoss(s, { turbo: true, tipX: tip.x, tipY: tip.y });
  } else if (s.hull < 5) {
    s.hull++;
  }
  s.boostTime = s.boss ? BOSS_TURBO_SECONDS : TURBO_DURATION; s.charge = 0;
  s.boosts++;
  s.events.push({ type: "turbo", x: DRILL_ANCHOR, y: s.y, repaired: s.boss ? (struck && hullBefore < 5) : (hullBefore < 5) });
  return true;
}
export function intersectsSculpture(f, worldX, y) {
  const intrude=formationClearance(f,worldX);
  if(intrude<=0)return false;
  const edge=tunnelCenter(worldX)+f.side*tunnelRadius(worldX);
  // 24px fair hull allowance. Only the central, visibly solid relief hits.
  return f.side*(y-edge)>-intrude-24;
}
export function updateRun(s, dt, up = false, down = false) {
  if (!s.running) return s;
  dt = clamp(dt, 0, 0.045);
  s.events.length = 0;
  // Round 10b drive-into-the-exit finish: the world is frozen and the
  // drill slides into the gate opening (the painter shrinks/fades it
  // by enterProgress) before the run is scored. No collisions, no
  // scroll, no timer — the gate waits at the drill anchor (clamped
  // below) and she enters it.
  if (s.enterTime != null) {
    s.enterTime += dt;
    const p = clamp(s.enterTime / EXIT_ENTER_SECONDS, 0, 1);
    const eased = p * p * (3 - 2 * p);
    s.enterProgress = p;
    s.enterSlide = Math.round(88 * eased);
    if (p >= 1) {
      if (s.damageTaken === 0) {
        s.cleanBonus = 500; s.score += s.cleanBonus;
        s.events.push({ type: "clean-run", x: DRILL_ANCHOR, y: s.y });
      }
      s.running = false; s.ended = true;
      s.result = "complete";
      s.events.push({ type: "end", result: s.result });
    }
    return s;
  }
  // During a boss Turbo the auger auto-aims at the guardian: the 0.72s
  // boost is too short to close a large vertical gap by hand, so a strike
  // fired while roughly aligned still lands. The assist only engages within
  // 300px of the guardian — a wildly misaligned strike still misses, and
  // the player can always steer in first. Player steering resumes after.
  const bossAim = s.boss && s.boostTime > 0 && Number.isFinite(s.bossY)
    && Math.abs(s.y - s.bossY) <= 300
    ? clamp((s.bossY - s.y) / 120, -0.72, 0.72) : null;
  const target = bossAim !== null ? bossAim : up && !down ? -0.72 : down && !up ? 0.72 : 0;
  s.pitch += (target - s.pitch) * Math.min(1, dt * 6.5);
  s.y = clamp(s.y + Math.sin(s.pitch) * 330 * dt, 65, DRILL_HEIGHT - 65);
  const boosted = s.boostTime > 0;
  // The two boss routes stop forward movement at their arenas. All existing
  // collision and collection loops are skipped while a boss is active, so
  // regular cave formations cannot inflict invisible damage in the battle.
  if(s.hull>0&&expeditionBossKind(s.stageIndex)&&
      (s.boss||s.time+dt>=BOSS_INTRO_TIME)){
    s.time+=dt;
    s.boostTime=Math.max(0,s.boostTime-dt);
    s.hitCooldown=Math.max(0,s.hitCooldown-dt);
    s.shock=Math.max(0,s.shock-dt);
    if(!s.boss)startExpeditionBoss(s,tunnelCenter);
    // The boss fight runs on its own clock (bossTimeLeft), not the route
    // timer: reaching the arena with hull left buys a full window to land
    // the required strikes. s.time still advances (notice expiry uses it).
    if(s.boss&&s.bossTimeLeft!=null)s.bossTimeLeft-=dt;
    const tip=drillTipPosition(s);
    updateExpeditionBoss(s,dt,{
      tipX:tip.x,tipY:tip.y,boosted:s.boostTime>0,onHit:takeHit
    });
    if(s.bossDefeated){
      if(s.damageTaken===0){
        s.cleanBonus=500;s.score+=500;
        s.events.push({type:"clean-run",x:DRILL_ANCHOR,y:s.y});
      }
      finishExpeditionBossStage(s);
    }else if(s.hull<=0||(s.bossTimeLeft!=null?s.bossTimeLeft<=0:s.time>=s.duration)){
      s.running=false;s.ended=true;
      s.result=s.hull<=0?"hull":"boss-timeout";
      s.time=Math.min(s.duration,s.time);
      s.events.push({type:"end",result:s.result});
    }
    return s;
  }
  const speed = boosted ? 480 : 310 + Math.min(42, s.time * 0.48);
  s.scroll += speed * dt;
  s.distance = s.scroll-(s.stageStartX||0);
  s.time += dt;
  // Anchor the exit gate once, in the last seconds of a world run,
  // just inside the right edge of the canvas. It then scrolls left
  // with the world toward the drill — but CLAMPED at the drill anchor:
  // the gate arrives at her and waits there, it never scrolls past
  // her (round 10b: the old anchor let the gate end half off-screen
  // with the drill already past its center). It never removes time
  // from the playable route. Boss worlds never anchor one: since the
  // 30s tunnel remake their route timer runs past the old 2.5s window
  // before the arena, and the arena is their finale — a gate would
  // be a false ending.
  if(s.stageIndex!==null&&!expeditionBossKind(s.stageIndex)&&!s.boss&&s.exitGateX==null
    &&s.time>=s.duration-2.2)s.exitGateX=s.scroll+610;
  if(s.exitGateX!=null)s.exitGateX=Math.max(s.exitGateX,s.scroll+DRILL_ANCHOR);
  s.boostTime = Math.max(0, s.boostTime - dt);
  s.hitCooldown = Math.max(0, s.hitCooldown - dt);
  s.shock = Math.max(0, s.shock - dt);
  s.passage = s.stageIndex===null ? clamp(1 + Math.floor(s.time / 15), 1, 5) : s.stageIndex+1;
  const worldX = s.scroll + DRILL_ANCHOR;
  const routeMid = tunnelCenter(worldX);
  const outside = Math.abs(s.y - routeMid) > tunnelRadius(worldX) - 43;
  // Settle-in grace: no wall damage in the opening (3s normally, 8s in
  // boss worlds — see openingGraceSeconds), while the player orients.
  if (outside && s.hitCooldown <= 0 && !boosted && s.time >= openingGraceSeconds(s.stageIndex)) takeHit(s);
  // Collision follows the SAME world-anchored illustrated overhangs/floor rises.
  // A smaller elliptical core, not the full rectangular transparent image,
  // creates fair dodges. Check toward the real drill nose, not the cockpit.
  const tip = drillTipPosition(s);
  const tipWorldX = s.scroll + tip.x;
  const tipY = tip.y;
  drillBreakables(s,dt,{x:tipWorldX,y:tipY},boosted);
  updateCrystalShutters(s,tipWorldX,tipY,boosted,takeHit,tunnelCenter,tunnelRadius);
  updateExpeditionHazards(s,tipWorldX,tipY,boosted,takeHit,tunnelCenter,tunnelRadius);
  // Each passage now has one optional expedition commission; completion is
  // event-driven and pays once, independently of the three-star challenge.
  if(!s.objectives.barkroot&&s.events.some(e=>e.type==="break-wall"&&e.material==="earth")){
    s.objectives.barkroot=true;s.objectiveBonus+=250;s.score+=250;
    if(s.stageIndex===0)s.worldObjective=true;
    s.events.push({type:"objective-complete",mission:"barkroot",points:250});
  }
  if(!s.objectives.ruby&&s.events.some(e=>
    (e.type==="shutter-dodged"||e.type==="shutter-shatter")&&e.id==="ruby-shutter")){
    s.objectives.ruby=true;s.objectiveBonus+=350;s.score+=350;
    s.events.push({type:"objective-complete",mission:"ruby",points:350});
  }
  for (const formation of FORMATION_LAYOUT) {
    if (!formation.obstacle || s.formationHits.includes(formation.at)) continue;
    if (!intersectsSculpture(formation, tipWorldX, tipY)) continue;
    s.formationHits.push(formation.at); // One contact per geological obstacle.
    if (boosted) {
      s.score += 125; s.shards++;
      s.events.push({type:"shatter",x:tip.x,y:tipY});
    // Settle-in grace covers formations too, like walls: the boss worlds'
    // first hard formations sit 26-186px ahead of the spawn tip (0.1-0.6s
    // of reaction time), so without this the drill could lose 2 hull
    // before the player has oriented. The formation is still consumed.
    // Boss worlds use the 8s opening grace (see openingGraceSeconds).
    } else if (s.hitCooldown<=0&&s.time>=openingGraceSeconds(s.stageIndex)) takeHit(s);
  }
  for (let i = 0; i < s.objects.length; i++) {
    const obj = s.objects[i];
    const rock = obj.kind === "rock" || obj.kind === "spike";
    const collisionX = rock ? tipWorldX : worldX;
    const collisionY = rock ? tipY : s.y;
    if (obj.taken || obj.x < collisionX - 95 || obj.x > collisionX + 85) continue;
    const deltaX = obj.x - collisionX;
    const deltaY = obj.y - collisionY;
    const distance = Math.hypot(deltaX * 0.78, deltaY);
    if (distance >= obj.radius + (obj.kind === "spike" ? 32 : 30)) continue;
    obj.taken = true;
    if (obj.kind === "rock" || obj.kind === "spike") {
      if (boosted) {
        s.score += 125; s.shards++;
        s.events.push({ type: "shatter", x: (rock ? tip.x : DRILL_ANCHOR) + deltaX, y: obj.y });
      // Course rocks/spikes share the opening grace: no damage in the
      // settle-in, like walls, formations and hazards.
      } else if (s.hitCooldown <= 0 && s.time >= openingGraceSeconds(s.stageIndex)) takeHit(s);
      continue;
    }
    if (s.time - s.lastCatch > 2.3) s.combo = 0;
    s.combo = Math.min(12, s.combo + 1);
    s.lastCatch = s.time;
    const value = obj.kind === "bone" ? 70 : obj.kind === "cheese" ? 110 : obj.kind === "cache" ? 480 : 90;
    s.score += value * Math.max(1, Math.ceil(s.combo / 3)) * (boosted ? 2 : 1);
    s.charge = clamp(s.charge + (obj.kind === "cache" ? 32 : 6), 0, 100);
    if (obj.kind === "bone") s.bones++;
    else if (obj.kind === "cheese") s.cheese++;
    else if (obj.kind === "gem" || obj.kind === "cache") s.gems++;
    s.events.push({ type: "pickup", kind: obj.kind, x: DRILL_ANCHOR + deltaX, y: obj.y, combo: s.combo });
  }
  if (s.hull <= 0 || s.time >= (s.duration||RUN_DURATION)) {
    // Round 10b: with an exit gate anchored and waiting at the drill,
    // the timer ending starts the drive-into-the-gate finish instead
    // of stopping dead (the entering branch at the top of updateRun
    // advances it and scores the run). A hull loss still ends at once.
    if (s.hull > 0 && s.exitGateX != null && s.enterTime == null) {
      // The gate animation is presentation time, not part of the run clock.
      s.time = Math.min(s.duration || RUN_DURATION, s.time);
      s.enterTime = 0; s.enterProgress = 0; s.enterSlide = 0;
      s.events.push({ type: "exit-enter", x: DRILL_ANCHOR, y: s.y });
    } else {
      if (s.hull > 0 && s.damageTaken === 0) {
        s.cleanBonus = 500; s.score += s.cleanBonus;
        s.events.push({ type: "clean-run", x: DRILL_ANCHOR, y: s.y });
      }
      s.running = false; s.ended = true;
      s.result = s.hull > 0 ? "complete" : "hull";
      s.time = Math.min(s.duration||RUN_DURATION, s.time);
      s.events.push({ type: "end", result: s.result });
    }
  }
  return s;
}
function takeHit(s) {
  s.hull--; s.damageTaken++; s.hitCooldown = 1.45; s.shock = 0.42; s.combo = 0;
  s.events.push({ type: "hit", x: DRILL_ANCHOR, y: s.y });
}
