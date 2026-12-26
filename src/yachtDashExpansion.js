import { CAPTAIN_LEVELS } from "./captainLevels.js";

const art = (chapter, file) => "/yacht-dash/" + chapter + "/" + file + ".webp";
export const YACHT_RUN_SECONDS = 75;
/* Mitchell (2026-11-25): the first three voyages quicken to a 60-second
   pace WITHOUT losing content — the same waves, treats and set pieces,
   flown faster. Chapters 1-3 compress their former 67.5s of content into
   60s: spawn intervals scale by 60/67.5 and travel speeds by 67.5/60, so
   the wave count per run and the on-screen density are unchanged. The
   Emperor's Finale (75s) and the boss arena (90s) keep their pace. */
export const YACHT_QUICKENED_SECONDS = 60;
export const YACHT_FIRST_TWO_SECONDS = 50;
const YACHT_LEGACY_SECONDS = YACHT_RUN_SECONDS * .9; // 67.5
export function yachtCompression(chapterId) {
  return chapterId === "sakura" || chapterId === "typhoon"
    ? YACHT_FIRST_TWO_SECONDS / YACHT_LEGACY_SECONDS
    : chapterId === "moonlight" ? YACHT_QUICKENED_SECONDS / YACHT_LEGACY_SECONDS : 1;
}
export function yachtRunSeconds(chapterIndex) {
  const index = Number(chapterIndex);
  if (index === 3) return YACHT_RUN_SECONDS;
  if (index === 4) return 90;
  if (index === 0 || index === 1) return YACHT_FIRST_TWO_SECONDS;
  return YACHT_QUICKENED_SECONDS;
}
export function yachtSceneSeconds(chapterIndex) {
  return yachtRunSeconds(chapterIndex) / 5;
}
export function yachtSceneIndex(chapterIndex, elapsed) {
  return Math.min(4, Math.max(0, Math.floor(Math.max(0, elapsed) / yachtSceneSeconds(chapterIndex))));
}
export const YACHT_EXTRA_TREAT_MS = Math.round(8500 / 1.20); // 20% more frequent bonus treats, with obstacle cadence unchanged.
export function yachtExtraTreatMs(chapterId) {
  // Bonus treats follow the same compression as the wave schedule, so a
  // quickened chapter keeps the same number of bonus treats per run.
  return Math.round(YACHT_EXTRA_TREAT_MS * yachtCompression(chapterId));
}
export const YACHT_CLEAN_PASS_POINTS = 25;
export const YACHT_CLEAN_PASS_TURBO = 8;

// Playtest mode: all chapters are immediately selectable, without progression locks.
export const YACHT_PLAYTEST_ALL_LEVELS = true;
export function yachtPlayableLimit(unlockedLevel) {
  return YACHT_PLAYTEST_ALL_LEVELS ? YACHT_CHAPTERS.length - 1 : yachtUnlockedLevel(unlockedLevel);
}


/**
 * Each chapter is a complete voyage. Five paintings cycle during that chapter;
 * completing one chapter unlocks the next one (not another scene of the same run).
 *
 * All 39 approved images now live in public/yacht-dash/ with a SHA-256
 * asset manifest. The original Sakura scenery remains untouched.
 */
export const YACHT_CHAPTERS = Object.freeze([
  {
    id: "sakura", name: "Sakura Strait", destination: "SAKURA COVE",
    description: "The original Japanese coastal voyage. Collect treats and navigate the torii strait.",
    climate: "sunlit", cadence: 650, pace: 0,
    victory: art("victories", "sakura"), unlockedBy: null, scenes: null, sceneTitles: null
  },
  {
    id: "typhoon", name: "Typhoon Passage", destination: "STORMBREAK PORT",
    description: "Ride out the squall. Wide reefs, fallen logs and a torii with a clear center passage. One supply chest restores hull and Turbo.",
    climate: "storm", cadence: 2250, pace: .13, unlockedBy: "sakura",
    victory: art("victories", "typhoon"),
    sceneTitles: ["Gathering Squall", "Temple Cliffs", "Thunder Gate",
      "Lanterns in the Storm", "Stormbreak Horizon"],
    scenes: [
      art("typhoon", "01-approaching-squall"), art("typhoon", "02-temple-cliffs"),
      art("typhoon", "03-torii-waterfalls"), art("typhoon", "04-lantern-storm"),
      art("typhoon", "05-storm-clears")
    ]
  },
  {
    id: "moonlight", name: "Moonlight Regatta", destination: "MOONLIGHT QUAY",
    description: "A lantern-lit race with larger floating barriers and rival yachts. One supply chest restores hull and Turbo.",
    climate: "moonlit", cadence: 2150, pace: .19, unlockedBy: "typhoon",
    victory: art("victories", "moonlight"),
    sceneTitles: ["Race at Moonrise", "Torii Under Stars", "Moonlit Shrine Bay",
      "Blossom Channel", "Regatta Finish"],
    scenes: [
      art("moonlight", "01-regatta-arrival"), art("moonlight", "02-torii-moonrise"),
      art("moonlight", "03-shrine-bay"), art("moonlight", "04-blossom-channel"),
      art("moonlight", "05-harbor-pagoda")
    ]
  },
  {
    id: "emperor", name: "The Emperor's Finale", destination: "IMPERIAL MARINA",
    description: "The imperial championship combines large barriers, arch passages and rival yachts. One supply chest restores hull and Turbo.",
    climate: "sunlit", cadence: 2050, pace: .28, unlockedBy: "moonlight",
    victory: art("victories", "emperor"),
    sceneTitles: ["Imperial Harbor", "Ceremonial Waterway", "Golden Palace Bay",
      "Twilight at the Marina", "The Emperor's Approach"],
    scenes: [
      art("emperor", "01-imperial-harbor"), art("emperor", "02-ceremonial-waterway"),
      art("emperor", "03-gilded-sunset-bay"), art("emperor", "04-twilight-palace-marina"),
      art("emperor", "05-palace-final-approach")
    ]
  },
  {
    id: "kuroi-finale", name: "Kuroi's Last Charge", destination: "FIREWORKS QUAY",
    description: "The grand finale — an arena duel in the Emperor's harbor. Sail freely, dash clear of Kuroi's charges, and wreck him on the harbor furniture through three phases. The last charge ends at the fireworks barge.",
    climate: "moonlit", cadence: 2000, pace: .15, unlockedBy: "emperor", mode: "boss",
    victory: "/yacht-dash/kuroi-arena/victory-kuroi-finale.webp",
    sceneTitles: ["Fireworks Quay", "The Black Cat Circles", "Lanterns at Dusk",
      "The Final Charge", "Gold and Red Sky"],
    scenes: [
      art("emperor", "01-imperial-harbor"), art("emperor", "02-ceremonial-waterway"),
      art("emperor", "03-gilded-sunset-bay"), art("emperor", "04-twilight-palace-marina"),
      art("emperor", "05-palace-final-approach")
    ]
  }
]);

export function yachtSceneFor(chapterIndex, elapsed, originalSceneOrder = [0,1,2,3,4]) {
  const chapter = YACHT_CHAPTERS[Math.max(0, Math.min(YACHT_CHAPTERS.length - 1, chapterIndex))];
  const index = yachtSceneIndex(chapterIndex, elapsed);
  const fallback = CAPTAIN_LEVELS[originalSceneOrder[index] ?? index];
  if (chapter.id === "sakura") {
    return { ...fallback, chapterId: "sakura" };
  }
  return {
    id: chapter.id + "-" + index, name: chapter.sceneTitles[index], chapterId: chapter.id,
    background: chapter.scenes[index], fallbackBackground: fallback.background,
    climate: chapter.climate
  };
}

export function yachtUnlockedLevel(stored) {
  const parsed = Number(stored);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(4, Math.floor(parsed))) : 0;
}

export function yachtNextUnlocked(current, completedChapter) {
  return Math.min(4, Math.max(yachtUnlockedLevel(current), completedChapter + 1));
}

/** Stage medal targets reward performance, but do not restrict playtesting access. */
/** Flavor of the three 25-second course phases; the original Sakura
 * phase text stays in CAPTAIN_PHASES. These are narrative, not difficulty gates. */
export const YACHT_CHAPTER_PHASES = Object.freeze({
  typhoon: {
    harbor: { name: "Gathering Squall", copy: "The wind rises. Watch for wreckage and deep reefs." },
    riviera: { name: "Storm Surge", copy: "The sea grows restless. Read the torii opening early." },
    sunset: { name: "Stormbreak Run", copy: "The squall begins to break. Bring Rosie into safe harbor." }
  },
  moonlight: {
    harbor: { name: "Lantern Start", copy: "The moon lights the starting channel. Gather the prizes." },
    riviera: { name: "Regatta Crossing", copy: "Rivals close in. Make each passing lane count." },
    sunset: { name: "Midnight Sprint", copy: "The finish lanterns are in sight. Hold the racing line." }
  },
  emperor: {
    harbor: { name: "Imperial Waters", copy: "The imperial course opens. Expect the unexpected." },
    riviera: { name: "The Emperor's Trial", copy: "Storm debris and rivals now share the royal channel." },
    sunset: { name: "Royal Finish", copy: "One final passage to the imperial podium." }
  },
  "kuroi-finale": {
    harbor: { name: "Kuroi Circles", copy: "The black cat circles the arena. Watch the charge line — dash clear and let him wreck himself." },
    riviera: { name: "Kuroi Presses", copy: "Now he fires: water-bombs and rockets join the charges. Keep moving." },
    sunset: { name: "The Final Charge", copy: "He fires WHILE he charges. Two more wrecks bring the fireworks barge in." }
  }
});

export const YACHT_CHAPTER_GOALS = Object.freeze({
  sakura: { score: 650, expert: 1450, nearMisses: 0, rivals: 0,
    preview: "Collect golden cheese and reach Sakura Cove.",
    description: "Reach Sakura Cove. Golden Cheese and clean cargo streaks earn medals." },
  typhoon: { score: 700, expert: 1350, nearMisses: 2, rivals: 0,
    preview: "Avoid the reefs. The torii center is clear.",
    description: "Survive the storm. Expert captains earn two clean near misses." },
  moonlight: { score: 800, expert: 1500, nearMisses: 0, rivals: 2,
    preview: "Outrace rivals and collect regatta prizes.",
    description: "Outrace the regatta fleet. Two yacht passes earn the highest honor." },
  emperor: { score: 850, expert: 1450, nearMisses: 2, rivals: 2,
    preview: "Master every hazard and earn imperial honors.",
    description: "Earn the imperial medal: survive, pass rivals, and sail with precision." },
  "kuroi-finale": { score: 600, expert: 1200, nearMisses: 2, rivals: 0,
    preview: "An arena duel: dash clear of nine charges across three phases.",
    description: "Defeat Kuroi in the arena: three crashes a phase, the last into the fireworks barge. Each crash restores one hull." }
});

export function yachtMedalsFor(chapterId, stats) {
  const goal = YACHT_CHAPTER_GOALS[chapterId];
  if (!goal || !stats.completed) return 0;
  const score = Number(stats.score) || 0;
  const lives = Number(stats.lives) || 0;
  const nearMisses = Number(stats.nearMisses) || 0;
  const rivalsPassed = Number(stats.rivalsPassed) || 0;
  let stars = 1;
  if (score >= goal.score) stars++;
  if (score >= goal.expert && lives >= 2 &&
      nearMisses >= goal.nearMisses && rivalsPassed >= goal.rivals) stars++;
  return stars;
}

/** A single next goal makes the medal rules understandable during playtests. */
export function yachtNextMedalHint(chapterId, stats) {
  const goal = YACHT_CHAPTER_GOALS[chapterId];
  if (!goal) return "";
  if (!stats.completed) return "Complete this passage to earn the first medal.";
  const score = Number(stats.score) || 0;
  const lives = Number(stats.lives) || 0;
  const nearMisses = Number(stats.nearMisses) || 0;
  const rivalsPassed = Number(stats.rivalsPassed) || 0;
  if (score < goal.score) return `Next medal: reach ${goal.score.toLocaleString()} points.`;
  if (score < goal.expert) return `Gold: reach ${goal.expert.toLocaleString()} points.`;
  if (lives < 2) return "Gold: finish with two or more hull points intact.";
  if (nearMisses < goal.nearMisses)
    return `Gold: make ${goal.nearMisses} clean near misses.`;
  if (rivalsPassed < goal.rivals)
    return `Gold: pass ${goal.rivals} rival yachts without colliding.`;
  return "All three medals earned. An exemplary voyage.";
}

/** Store only known chapter keys and bounded numeric stats from local storage. */
export function parseYachtRecords(serialized) {
  let input;
  try { input = JSON.parse(serialized || "{}"); } catch { return {}; }
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const records = {};
  for (const { id } of YACHT_CHAPTERS) {
    const record = input[id];
    if (!record || typeof record !== "object") continue;
    const best = Number(record.best);
    const medals = Number(record.medals);
    records[id] = {
      best: Number.isFinite(best) ? Math.max(0, Math.min(9999999, Math.floor(best))) : 0,
      medals: Number.isFinite(medals) ? Math.max(0, Math.min(3, Math.floor(medals))) : 0
    };
  }
  return records;
}

export function updateYachtRecords(records, chapterId, score, medals) {
  if (!YACHT_CHAPTERS.some((stage) => stage.id === chapterId)) return records;
  const previous = records[chapterId] || { best: 0, medals: 0 };
  const best = Math.max(previous.best, Math.max(0, Number(score) || 0));
  const nextMedals = Math.max(previous.medals, Math.max(0, Number(medals) || 0));
  if (best === previous.best && nextMedals === previous.medals) return records;
  return { ...records, [chapterId]: { best, medals: nextMedals } };
}

export function isYachtHazard(kind) {
  return kind === "buoy" || kind === "obstacle" || kind === "rival";
}

/*
 * Larger, sparser hazards: a wide obstruction is one visual entity, with its
 * collision footprint explicitly mapped to two lanes. The gate's two pillars
 * occupy lanes 0 and 2; the center lane remains open under the beam.
 */
const SMALL_HAZARDS = Object.freeze({
  typhoon: ["storm-buoy", "fishing-skiff", "drift-net", "fallen-stone-lantern"],
  moonlight: ["moonlight-race-buoy", "regatta-beacon", "fan-raft"],
  emperor: ["storm-buoy", "regatta-beacon", "fallen-stone-lantern"]
});
const WIDE_HAZARDS = Object.freeze({
  typhoon: ["reef-rocks", "driftwood", "driftwood"],
  moonlight: ["lantern-raft", "taiko-barge", "driftwood"],
  emperor: ["reef-rocks", "driftwood", "barrel-raft", "driftwood"]
});
const collection = (kind, lane) => ({ kind, lane });
const obstacle = (asset, lane, options = {}) => ({
  kind: "obstacle", lane, asset: art("obstacles", asset),
  label: "Avoid " + asset.replaceAll("-", " "),
  ...options
});
const spanObstacle = (asset, side) => obstacle(asset, side, {
  footprint: "wide", blockedLanes: [side, side + 1]
});
const toriiGate = () => ({
  ...obstacle("storm-torii", 1, {
    footprint: "arch", blockedLanes: [0, 2],
    label: "Torii passage"
  }),
  asset: art("kuroi", "torii-passage")
});

/** Large art overlaps the ship earlier than a small 46px collectible.
 * Start collision when its leading edge reaches the yacht, not when the art
 * has already covered the player's ship. All hazards clear at the same point. */
/**
 * Portrait course perspective. New-stage objects first appear at the far
 * waterline, then steadily grow as they approach Rosie's yacht. Sakura's
 * original movement/appearance remains unchanged.
 */
export function yachtApproachAt(y) {
  const t = Math.max(0, Math.min(1, (Number(y) + 12) / 120));
  return {
    top: 47 + 55 * t,
    scale: 0.30 + 0.70 * t,
    opacity: Math.min(1, 0.62 + t)
  };
}

/** Pickups now approach along the surface of the water like obstacles, with
 * a restrained perspective change so small treats remain readable. */
export function yachtPickupApproachAt(y) {
  const perspective = yachtApproachAt(y);
  const t = Math.max(0, Math.min(1, (Number(y) + 12) / 120));
  return { ...perspective, scale: .70 + .30 * t, opacity: .87 + .13 * t };
}
export function yachtMovementMultiplier(kind) {
  return kind === "supply" ? 1.25 :
    ["ball", "treat", "cheese"].includes(kind) ? 1.10 : 1;
}

/**
 * Keep new rewards out of the same release corridor as another fresh reward,
 * an approaching obstacle, or either a rival's current/future drift lane.
 * Later hazards are already separated in depth and need not block a delivery.
 */
export function yachtBonusTreatLane(items, preferred, captainLane = preferred) {
  const occupied = new Set();
  for (const item of items || []) {
    if (!Number.isFinite(item?.y) || item.y < -12 || item.y > 32) continue;
    if (isYachtHazard(item.kind)) {
      for (const lane of yachtOccupiedLanes(item)) occupied.add(lane);
      if (item.kind === "rival" && !item.drifted) {
        occupied.add(yachtRivalAttackLane(item.lane, captainLane));
      } else if (item.driftTo !== undefined && !item.drifted) {
        occupied.add(item.driftTo);
      }
    } else if (["ball", "treat", "cheese", "supply"].includes(item.kind)) {
      occupied.add(item.lane);
    }
  }
  const start = Math.max(0, Math.floor(preferred || 0)) % 3;
  for (let offset = 0; offset < 3; offset++) {
    const lane = (start + offset) % 3;
    if (!occupied.has(lane)) return lane;
  }
  return -1;
}

/**
 * A gentle pickup-led opening teaches the helm before Sakura's first buoy.
 * Further cargo varies by roll, but buoys never arrive back-to-back and
 * Golden Cheese periodically returns to keep Turbo attainable.
 */
export function yachtSakuraDelivery(sequence, randomIndex) {
  const step = Math.max(0, Math.floor(sequence));
  if (step < 3) return {
    kind: ["ball", "treat", "cheese"][step], lane: 1
  };
  const lane = randomIndex(3);
  if (step % 10 === 7 || (step % 40 === 19 && step % 3 !== 0 && step % 9 !== 0)) return { kind: "buoy", lane };
  if (step % 9 === 0) return { kind: "cheese", lane };
  if (step % 3 === 0) return { kind: "treat", lane };
  const roll = randomIndex(100);
  return { kind: roll < 43 ? "ball" : roll < 91 ? "treat" : "cheese", lane }; // ~20% more Sakura treats without increasing buoy spawns.
}

/**
 * Prevent fast random obstacles from catching a slower treat as it nears the
 * hull. There is still slight variety, but objects share a coherent flow.
 */
export function yachtObjectSpeed(chapterId, kind, randomIndex) {
  const isDanger = isYachtHazard(kind);
  const base = isDanger ? 1.93 : chapterId === "sakura" ? 2.09 : 2.13;
  const speed = base + Math.max(0, Math.min(4, randomIndex(5))) * .025;
  // Quickened chapters fly proportionally faster so the compressed spawn
  // schedule keeps the same on-screen density (see yachtCompression).
  return speed / yachtCompression(chapterId);
}

/**
 * Chapter-aware beats: generous opening water, increasingly brisk finish,
 * and extra warning time before imposing hazards. Every chapter stays well
 * below a visually crowded conveyor of sprites.
 */
export function yachtSpawnInterval(chapterId, phaseKey, sequence) {
  const step = Math.max(0, Math.floor(Number(sequence) || 0));
  const swing = [0, 55, -45, 35, -30][step % 5];
  if (chapterId === "sakura") {
    const base = phaseKey === "harbor" ? 1160 :
      phaseKey === "riviera" ? 1050 : 950;
    return Math.round((base + swing) * .95 * yachtCompression(chapterId));
  }
  const stage = YACHT_CHAPTERS.find(chapter => chapter.id === chapterId);
  const base = stage?.cadence ?? 2200;
  const factor = phaseKey === "harbor" ? 1.07 :
    phaseKey === "sunset" ? .94 : 1;
  const encounter = yachtWaveFor(chapterId, step, () => 1)[0];
  const margin = encounter?.footprint === "arch" ? 440 :
    encounter?.footprint === "wide" ? 280 :
    encounter?.kind === "rival" ? 190 :
    isYachtHazard(encounter?.kind) ? 100 : -95;
  return Math.round((base * factor + margin + swing) * .94 * yachtCompression(chapterId));
}

/**
 * Per-art perspective adjustments. Keep the obstacle's logical footprint
 * separate from its visual size so resizing never silently changes hit tests.
 */
export function yachtAssetScale(asset) {
  if (typeof asset !== "string") return 1;
  const scaleByAsset = {
    "fishing-skiff.webp": 3.51, // Rowboat +30%
    "fan-raft.webp": 1.778, // Fan +40%
    "moonlight-race-buoy.webp": 3.312, // Crescent pillars +20%
    "regatta-beacon.webp": 3.312,
    "barrel-raft.webp": 0.5265, // Barrel another 10% smaller
    "taiko-barge.webp": 0.64, // Drum -20% (latest requested adjustment)
    "fireworks-barge.webp": 1.15, // Fireworks barge — the finale crash target
    "kuroi-charge.webp": 2.673, // Additional 20%; keep all turn frames consistent
    "kuroi-turn-port.webp": 2.673,
    "kuroi-turn-starboard.webp": 2.673,
    "cargo-crate.webp": 1.50, // Supplies +25%
    "lantern-raft.webp": 0.65, // Lantern raft -35%
    "drift-net.webp": 1.65, // Net +65%
    "torii-passage.webp": 1.16, // Taller underpass; width is tuned separately
    "driftwood.webp": 1.08
  };
  const name = asset.slice(asset.lastIndexOf("/") + 1);
  return scaleByAsset[name] ?? 1;
}

/** Make course gestures intentional: a long horizontal flick crosses two lanes,
 * while vertical scrolling never changes the helm. */
export function yachtSwipeSteps(deltaX, deltaY, courseWidth) {
  const x = Number(deltaX), y = Number(deltaY), width = Number(courseWidth);
  if (![x, y, width].every(Number.isFinite) || width <= 0) return 0;
  if (Math.abs(y) > 24 && Math.abs(y) >= Math.abs(x)) return 0;
  if (Math.abs(x) < 28) return 0;
  return Math.sign(x) * (Math.abs(x) >= Math.max(96, width * .34) ? 2 : 1);
}

/** Read the leading approaching hazard rather than flashing warnings for
 * distant obstacles. A rival's signaled drift is its upcoming occupied lane. */
/**
 * Kuroi can turn one lane toward Rosie's CURRENT lane. When already lined up,
 * he stays on course rather than inexplicably turning away.
 */
export function yachtRivalAttackLane(from, captainLane) {
  const origin = Math.max(0, Math.min(2, Math.round(Number(from) || 0)));
  const target = Math.max(0, Math.min(2, Math.round(Number(captainLane) || 0)));
  return origin + Math.sign(target - origin);
}

export function yachtThreatForecast(items, captainLane = 1) {
  if (!Array.isArray(items)) return null;
  const imminent = items.filter(item => isYachtHazard(item?.kind) &&
    Number.isFinite(item.y) && item.y >= 18 && item.y <= 91)
    .sort((a, b) => b.y - a.y)[0];
  if (!imminent) return null;
  const occupied = imminent.kind === "rival" && !imminent.drifted
    // A boss Kuroi charges down a fixed, telegraphed lane: forecast that lane,
    // not the live attack lane (which would move if Rosie steers mid-charge).
    ? imminent.boss && imminent.driftTo !== undefined
      ? [imminent.driftTo] : [yachtRivalAttackLane(imminent.lane, captainLane)]
    : imminent.driftTo !== undefined && !imminent.drifted
      ? [imminent.driftTo] : yachtOccupiedLanes(imminent);
  const blocked = [0, 1, 2].filter(lane => occupied.includes(lane));
  return {
    kind: imminent.kind,
    blocked,
    urgent: imminent.y >= 54,
    open: [0, 1, 2].filter(lane => !blocked.includes(lane))
  };
}

/** Use the authoritative lane ref for instantaneous touch/keyboard response. */
export function yachtClampLane(current, direction) {
  const base = Number.isFinite(Number(current)) ? Number(current) : 1;
  const delta = Number.isFinite(Number(direction)) ? Number(direction) : 0;
  return Math.max(0, Math.min(2, Math.round(base + delta)));
}

/** In-game impact grace freezes along with gameplay when the player pauses. */
export const YACHT_IMPACT_GRACE_MS = 1450;
export function yachtCanTakeHit(graceRemainingMs, alreadyHitThisTick = false) {
  return !alreadyHitThisTick && (Number(graceRemainingMs) || 0) <= 0;
}

export function yachtCatchStart(item) {
  return item.footprint === "arch" ? 60 :
    item.footprint === "wide" ? 65 :
    item.kind === "rival" ? 74 : 77;
}

export function yachtOccupiedLanes(item) {
  return item.blockedLanes ?? [item.lane];
}

export function yachtTouchesHazard(item, lane) {
  return isYachtHazard(item.kind) && yachtOccupiedLanes(item).includes(lane);
}

export function yachtNearMiss(item, lane) {
  return isYachtHazard(item.kind) &&
    !yachtTouchesHazard(item, lane) &&
    yachtOccupiedLanes(item).some((blocked) => Math.abs(blocked - lane) === 1);
}

/* Exactly one emergency cargo chest may appear per new chapter, after the
 * first major obstacles. It repairs one hull, recharges Turbo and awards points.
 * The original Sakura game and its pickup frequencies are left intact. */
// All lane-game images are warmed before their first on-course appearance.
export function yachtPickupArtPaths(chapterId) {
  const paths = new Set(["/captain-pickup-tennis.webp", "/captain-pickup-bone.webp", "/captain-pickup-buoy.webp", "/yacht-dash/pickups/sakura-golden-cheese.png"]);
  if (chapterId === "sakura") return [...paths];
  for (let sequence=0; sequence<100; sequence++) {
    for (const item of yachtWaveFor(chapterId, sequence, () => 1)) if (item.asset) paths.add(item.asset);
  }
  if (chapterId === "moonlight" || chapterId === "emperor") {
    paths.add("/yacht-dash/kuroi/kuroi-turn-port.webp");
    paths.add("/yacht-dash/kuroi/kuroi-turn-starboard.webp");
  }
  return [...paths];
}

export function yachtWaveFor(chapterId, sequence, randomIndex) {
  if (chapterId === "sakura") return [];
  if (!SMALL_HAZARDS[chapterId]) return [collection("ball", randomIndex(3))];

  const lane = randomIndex(3);
  const side = lane === 2 ? 1 : lane;
  const safeLane = side === 0 ? 2 : 0;
  const cargo = sequence % 7 === 0 ? "cheese" : sequence % 3 === 0 ? "treat" : "ball";

  if (sequence === 12) {
    return [{
      kind: "supply", lane, label: "Emergency supplies - restore one hull and recharge Turbo",
      asset: art("obstacles", "cargo-crate"),
      points: 150, turbo: 60
    }];
  }

  if ((chapterId === "typhoon" || chapterId === "emperor") &&
      (sequence === 6 || sequence === 22)) return [toriiGate()];

  // The rival yacht is a single, readable encounter, not one of several
  // small hazards appearing in the same frame.
  if ((chapterId === "moonlight" && sequence % 9 === 4) ||
      (chapterId === "emperor" && sequence % 10 === 4)) {
    return [{
      kind: "rival", lane,
      label: "Kuroi - rival yacht ramming attack",
      asset: art("kuroi", "kuroi-charge")
    }];
  }

  if (sequence % 5 === 2) {
    const choices = WIDE_HAZARDS[chapterId];
    return [spanObstacle(choices[Math.floor(sequence / 5) % choices.length], side)];
  }

  if (sequence % 7 === 1) {
    const choices = SMALL_HAZARDS[chapterId];
    return [obstacle(choices[Math.floor(sequence / 7) % choices.length], lane)];
  }

  // A few extra low-priority debris encounters; the director still protects
  // the gap between hazards and prioritizes gates and Kuroi.
  if (sequence % 13 === 9) {
    const choices = SMALL_HAZARDS[chapterId];
    return [obstacle(choices[Math.floor(sequence / 13) % choices.length], lane)];
  }
  // One reward per wave, with breathing room between large obstacles.
  return [collection(cargo, sequence % 4 === 0 ? safeLane : lane)];
}

/**
 * The authored sequence defines WHAT can appear; the encounter director
 * decides when adjacent hazards are too punishing. Priority preserves the
 * torii, rival yacht and large set pieces, replacing only redundant hazards
 * with a reward beat. The plan is deterministic for a full 75-second run.
 */
const DIRECTOR_WAVES = 100;
const encounterPlans = new Map();
const yachtHazardPriority = (item) =>
  item?.footprint === "arch" ? 5 :
  item?.kind === "rival" ? 4 :
  item?.footprint === "wide" ? 3 :
  isYachtHazard(item?.kind) ? 1 : 0;

function yachtEncounterPlan(chapterId) {
  if (encounterPlans.has(chapterId)) return encounterPlans.get(chapterId);
  const candidates = Array.from({ length: DIRECTOR_WAVES }, (_, index) =>
    yachtWaveFor(chapterId, index, () => 1)[0]);
  const kept = new Set();
  for (let index = 0; index < candidates.length; index++) {
    const item = candidates[index];
    if (!isYachtHazard(item?.kind)) continue;
    if (!kept.has(index - 1)) {
      kept.add(index);
    } else if (yachtHazardPriority(item) > yachtHazardPriority(candidates[index - 1])) {
      // Upgrade the encounter rather than stacking two obstacles.
      kept.delete(index - 1);
      kept.add(index);
    }
  }
  encounterPlans.set(chapterId, kept);
  return kept;
}

/** A single readable obstacle at most every other wave. Running low on hull
 * suppresses occasional minor debris, never a torii or rival encounter. */
export function yachtPacedWaveFor(chapterId, sequence, randomIndex, lives = 3) {
  const wave = yachtWaveFor(chapterId, sequence, randomIndex);
  const encounter = wave[0];
  if (!isYachtHazard(encounter?.kind)) return wave;
  const redundant = !yachtEncounterPlan(chapterId).has(sequence);
  const emergencyRespite = Number(lives) <= 1 &&
    encounter.kind === "obstacle" && !encounter.footprint && sequence % 2 === 1;
  if (!redundant && !emergencyRespite) return wave;
  return [collection(sequence % 11 === 7 ? "cheese" : "treat", randomIndex(3))];
}

/** After a hazard, place the next regular reward on the safest natural route.
 * For a moving rival, forecast the lane it will occupy when passing Rosie. */
export function yachtFollowUpRewardLane(previousWave, captainLane = 1) {
  if (!Array.isArray(previousWave)) return null;
  const obstacle = previousWave.find(item => isYachtHazard(item?.kind));
  if (!obstacle) return null;
  const blocked = obstacle.kind === "rival"
    ? [yachtRivalAttackLane(obstacle.lane, captainLane)]
    : obstacle.driftTo !== undefined
      ? [obstacle.driftTo] : yachtOccupiedLanes(obstacle);
  const preferred = Math.max(0, Math.min(2, Number(captainLane) || 0));
  const open = [0, 1, 2].filter(lane => !blocked.includes(lane));
  if (!open.length) return null;
  return open.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0];
}


/** Kuroi has one recognisable yacht in every attack phase.
 * Flip direction by the actual committed lane change, not animation timing. */
export function yachtRivalSpriteFor(item) {
  if (item?.kind !== "rival") return item?.asset;
  if (!item.drifted || !item.turned) return art("kuroi", "kuroi-charge");
  const from = Number.isInteger(item.driftFrom) ? item.driftFrom : item.lane;
  return art("kuroi", item.driftTo < from ? "kuroi-turn-port" : "kuroi-turn-starboard");
}

/* The Kuroi boss finale's rules live in src/yachtArenaBoss.js — the epic
 * arena machine that replaced the lane finale's kuroiBossStep in the same
 * picker slot (chapter index 4, mode "boss"). */
