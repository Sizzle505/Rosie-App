/* Captain Rosie: Cosmic Odyssey - playable proof of concept, 2026-11-11.
 * No external dependencies; original image artwork remains in ./assets/.
 */
(() => {
 'use strict';
document.addEventListener('contextmenu',e=>e.preventDefault());
 const $ = id => document.getElementById(id);
 const ARCADE_SCENE_ART={
  'scene-arcade-nebula':'../captain-arcade-backgrounds/06-Cosmic-Odyssey-Nebula-Traverse.webp',
  'scene-arcade-blackhole':'../captain-arcade-backgrounds/07-Cosmic-Odyssey-Black-Hole-Observatory.webp',
  'scene-arcade-lunar':'../captain-arcade-backgrounds/08-Cosmic-Odyssey-Lunar-Starport.webp',
  'scene-arcade-starship':'../captain-arcade-backgrounds/09-Cosmic-Odyssey-Starship-Passage.webp'
 };
 const asset = name => window.COSMIC_ASSETS?.[name] || ARCADE_SCENE_ART[name] || `assets/${name}.webp`;
 const board=$('board'),frame=$('board-frame'),veil=$('veil'),message=$('message'),victoryOverlay=$('victory-overlay');
 // Web Audio music is independent of synthesized game effects.
 const music=window.parent===window && window.RosieMusicDirector?new window.RosieMusicDirector({baseUrl:'/rosie-music'}):null;
 const musicButton=$('music-toggle');
 if(musicButton&&!music)musicButton.style.display='none';
 let musicWarned=false;
 function musicPlay(state){
   // The embedded arcade delegates music to Rosie's single shared player;
   // its original sound effects stay local to this game.
   if(window.parent!==window){
     try{window.parent.postMessage({type:"rosieverse:music:scene",state,level},window.location.origin)}catch{}
     return;
   }
   if(!music)return;
   Promise.resolve(music.play(state)).catch(error=>{
     if(!musicWarned){console.warn('Cosmic Odyssey soundtrack unavailable',error);musicWarned=true;}
   });
 }
 function musicButtonState(){
   if(!musicButton||!music)return;
   musicButton.textContent=music.muted?'MUSIC OFF':'MUSIC ON';
   musicButton.setAttribute('aria-pressed',String(!music.muted));
   musicButton.title=music.muted?'Unmute soundtrack':'Mute soundtrack';
 }
 if(musicButton&&music){
   musicButtonState();
   musicButton.addEventListener('click',()=>{
     music.setMuted(!music.muted);musicButtonState();
     if(!music.muted&&phase==='start')musicPlay('menu');
     if(!music.muted&&phase==='playing')musicPlay('playing');
   });
 }
 document.addEventListener('pointerdown',()=>{if(phase==='start')musicPlay('menu')},{once:true});
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)music?.duck();
   else if(phase==='playing')music?.unduck();
 });
 const DIRS={up:[0,-1],right:[1,0],down:[0,1],left:[-1,0]};
 // Standalone, approved image assets imported from the earlier Rosie/Fiend batches.
 const EXTRA_ART=[
  'rosie-cruise','rosie-bank-left','rosie-bank-right','rosie-dodge','rosie-boost',
  'rosie-laser','rosie-rocket','chip-turn','chip-ascent','chip-rear','chip-dash',
  'chip-fire','chip-stun','jett-retreat','kitty-retreat','laser-bolt','chip-bolt','rosie-projectile'
 ];
 // Keep the approved individual combat poses ready before their first use.
 const artCache=new Map();
 function preloadArt(...ids){
  for(const id of ids){
   if(artCache.has(id))continue;
   const img=new Image();img.src=asset(id);artCache.set(id,img);
  }
 }
 preloadArt(...EXTRA_ART,'jett','chip','kitty-hq','jett-attack','chip-attack',
   'shield','explosion','laser-bolt','rosie-projectile','life');

 // Round 10 (Mitchell, corrected): BLACK HOLE OBSERVATORY is the finale
 // (level 10). RINGWORLD GARDENS stays at level 8; ANCIENT ALIEN RUINS
 // moves to level 9. Each level keeps its own seed/target/speed/scene,
 // and its VICTORY_STAGES entry moved with it (entries 9 and 10 swapped).
 const LEVELS=[
  {name:'NEBULA PASSAGE',tagline:'GALACTIC ARCHWAYS',scene:'arcade-nebula',seed:6900,target:18,speed:1,accent:'nebula'},
  {name:'METEOR MISCHIEF',tagline:'THE ASTEROID GAUNTLET',scene:'meteor',seed:9810,target:19,speed:.97,accent:'meteor'},
  {name:'LUNAR OUTPOST',tagline:'MOON COLONY RUN',scene:'arcade-lunar',seed:12263,target:20,speed:.95,accent:'lunar'},
  {name:'CRYSTAL CAVERNS',tagline:'THE AMETHYST DEEP',scene:'crystal',seed:16342,target:20,speed:.93,accent:'crystal'},
  {name:'VOLCANIC FOUNDRY',tagline:'MAGMA MACHINERY',scene:'foundry',seed:21831,target:21,speed:.91,accent:'foundry'},
  {name:'DERELICT STARSHIP',tagline:'GHOST SHIP CORRIDORS',scene:'arcade-starship',seed:24749,target:21,speed:.89,accent:'derelict'},
  {name:'COMET ICE CANYON',tagline:'FROSTBOUND FLIGHT',scene:'ice',seed:28112,target:22,speed:.87,accent:'ice'},
  {name:'RINGWORLD GARDENS',tagline:'THE ORBITAL SANCTUARY',scene:'garden',seed:32673,target:22,speed:.86,accent:'garden'},
  {name:'ANCIENT ALIEN RUINS',tagline:'THE FINAL RELIC',scene:'ruins',seed:39101,target:23,speed:.84,accent:'ruins'},
  {name:'BLACK HOLE OBSERVATORY',tagline:'EVENT HORIZON',scene:'arcade-blackhole',seed:35218,target:23,speed:.85,accent:'blackhole'}
 ];
 // Sixteen approved square triumph images, grouped by matching story sector.
 // Every approved file is used exactly once; the review-only extra is excluded.
 const VICTORY_STAGES=[
  ['nebula_pursuit_captain_rosie_strikes_back'],
  ['captain_rosie_s_cosmic_victory'],
  ['captain_rosie_s_lunar_victory','captain_rosie_s_cosmic_perp_walk'],
  ['captain_rosie_s_crystal_victory','rosie_s_triumphant_crystal_chase'],
  ['captain_rosie_molten_foundry_assault','captain_rosie_s_volcanic_foundry_victory','captain_rosie_s_molten_victory_escort'],
  ['captain_rosie_s_victory_in_the_starship_graveyard','captain_rosie_s_ricochet_victory'],
  ['crystal_victory_in_cosmic_skies'],
  ['captain_rosie_s_crystal_sky_victory'],
  ['captain_rosie_s_electrifying_escape'],
  ['captain_rosie_s_orbital_victory_custody','captain_rosie_s_cosmic_custody']
 ];
 const SCENES=[
  {id:'nebula',name:'NEBULA PASSAGE'},
  {id:'meteor',name:'METEOR MISCHIEF'},
  {id:'lunar',name:'LUNAR OUTPOST'},
  {id:'crystal',name:'CRYSTAL CAVERNS'},
  {id:'foundry',name:'VOLCANIC FOUNDRY'},
  {id:'derelict',name:'DERELICT STARSHIP'},
  {id:'ice',name:'COMET ICE CANYON'},
  {id:'garden',name:'RINGWORLD GARDENS'},
  {id:'ruins',name:'ANCIENT ALIEN RUINS'},
  {id:'blackhole',name:'BLACK HOLE OBSERVATORY'},
  {id:'nebula-alt',name:'NEBULA - ALT'},
  {id:'meteor-alt',name:'METEOR - ALT'},
  {id:'lunar-alt',name:'LUNAR - ALT A'},
  {id:'lunar-alt2',name:'LUNAR - ALT B'},
  {id:'arcade-nebula',name:'NEBULA TRAVERSE · NEW'},
  {id:'arcade-lunar',name:'LUNAR STARPORT · NEW'},
  {id:'arcade-starship',name:'DERELICT STARSHIP PASSAGE · NEW'},
  {id:'arcade-blackhole',name:'BLACK HOLE OBSERVATORY · NEW'}
 ];
 const ENEMY_INFO=[
  {id:'jett',name:'Jett Scroundrel',hp:1,speed:510,kind:'patrol',points:150},
  {id:'chip',name:'Chip Scurrio',hp:1,speed:465,kind:'patrol',points:175},
  {id:'kitty',name:'Kitty Xenovese',hp:3,speed:410,kind:'chase',points:400}
 ];
 let cols=11,rows=15,tile=26,grid=[],itemAt=new Map(),cells=[],entities=[],player=null,exitPos=null,warpPoints=[],warpCooldown=0;
 // Round 10: spike/energy barriers are destructible entities. Each barrier
 // span has HP 2 — a laser deals 1, a missile deals 2 — so a barrier falls
 // to exactly two laser hits or one missile hit. Fiend weapon damage is
 // a separate path (hit()) and is unchanged.
 let barriers=[],barrierSeq=0;
 let spikeWheels=new Map();
 const BARRIER_MAX_HP=2,LASER_DAMAGE=1,MISSILE_DAMAGE=2;
 let scene='nebula',enemyShots=[],running=false,phase='start',score=0,ammo=0,lives=3,got=0,target=18,deadCount=0,protectedUntil=0,slowUntil=0,shakeUntil=0;
 let boostCharges=0,boostUntil=0;const BOOST_MAX=2,BOOST_DURATION_MS=5000,BOOST_STEP_MS=95;
 let fiendGraceUntil={};
 let levelStartedAt=0,lastCarry=false;
 let lastTick=0,loopId=0,nextMoveAt=0,lastFacing='right',wantFacing='right',level=1,touchStart=null;
 let victorySceneIndex=0;
 let heldDir=null,pendingStep=false,pendingUntil=0,pausedAt=0,sessionId=0,aimPreview=null;
 let aimFacing='right',independentAim=false,oneStepStick=false;
 const pressedKeys=new Map(),STEP_MS=190;
 let gamepadDir=null;
 const key=(x,y)=>`${x},${y}`;const inside=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows;
 const open=(x,y)=>inside(x,y)&&grid[y][x]===0;
 const rand=(seed)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return ((seed>>>0)/4294967296)};
 const neighbors=(p)=>Object.entries(DIRS).map(([dir,v])=>({dir,x:p.x+v[0],y:p.y+v[1]})).filter(p=>open(p.x,p.y));
 const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
 function maze(seed){
  const rnd=rand(seed);grid=Array.from({length:rows},()=>Array(cols).fill(1));const trail=[[1,1]];grid[1][1]=0;
  while(trail.length){const cur=trail[trail.length-1];const options=[];
   for(const [dx,dy] of Object.values(DIRS)){const x=cur[0]+2*dx,y=cur[1]+2*dy;if(x>0&&x<cols-1&&y>0&&y<rows-1&&grid[y][x])options.push([x,y,dx,dy]);}
   if(!options.length){trail.pop();continue;}const [x,y,dx,dy]=options[Math.floor(rnd()*options.length)];grid[cur[1]+dy][cur[0]+dx]=0;grid[y][x]=0;trail.push([x,y]);
  }
  // A Pac-Man-inspired maze needs connected loops, not only a tree of dead ends.
  for(let y=2;y<rows-2;y++)for(let x=2;x<cols-2;x++){
   if(!grid[y][x])continue;
   const h=open(x-1,y)&&open(x+1,y);const v=open(x,y-1)&&open(x,y+1);
   if((h||v)&&rnd()<.31)grid[y][x]=0;
  }
  const cx=(Math.floor(cols/2)|1),cy=rows-2;
  for(let y=cy-2;y<=cy;y++)grid[y][cx]=0;
  grid[cy][cx-2]=0;grid[cy][cx-1]=0;grid[cy][cx+1]=0;grid[cy][cx+2]=0;
 }
 function bfs(from,goal,blocked=null){
  if(!goal || key(from.x,from.y)===key(goal.x,goal.y))return null;
  const q=[from],seen=new Set([key(from.x,from.y)]),step=new Map();
  for(let i=0;i<q.length;i++){
   const n=q[i];for(const cand of neighbors(n)){
    const k=key(cand.x,cand.y);if(seen.has(k)||k===blocked)continue;
    seen.add(k);step.set(k,{p:key(n.x,n.y),d:cand.dir});
    if(cand.x===goal.x&&cand.y===goal.y){let at=k;while(step.get(at)?.p!==key(from.x,from.y)){at=step.get(at)?.p;if(!step.has(at))return cand.dir;}return step.get(at)?.d || cand.dir;}
    q.push(cand);
   }
  }
  return null;
 }
 function nearestOpen(preferred){if(open(preferred.x,preferred.y))return preferred;for(let r=1;r<Math.max(cols,rows);r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if(Math.abs(dx)+Math.abs(dy)===r&&open(preferred.x+dx,preferred.y+dy))return{x:preferred.x+dx,y:preferred.y+dy};return{x:1,y:1};}
 function desiredMazeLayout(){
  const desktop=innerWidth>=760&&innerWidth>innerHeight;
  if(!desktop){
   const stage=document.querySelector('.cosmic-stage')?.getBoundingClientRect();
   // Round 10 (Mitchell): in fullscreen the board's gold outline fills
   // the full WIDTH of the screen, expanding vertically in proportion.
   // Rows are therefore chosen width-first: the largest odd row count
   // whose square cells, sized by the stage width, still fit the stage
   // height (bounded by the designed 15–19 row range).
   if(document.documentElement.classList.contains('cosmic-parent-expanded')&&stage?.width&&stage?.height){
    const tileW=stage.width/11;
    let fitRows=Math.floor(stage.height/Math.max(1,tileW));
    if(fitRows%2===0)fitRows-=1;
    return {cols:11,rows:Math.max(15,Math.min(19,fitRows))};
   }
   return window.CosmicMazeLayout.phone(stage?.width||innerWidth,stage?.height||innerHeight*.6);
  }
  // Large desktops use an Art Deco command console beside the full-height maze.
  // The 17×11 field fits the resulting tall play area without wasted space.
  if(innerWidth>=1100&&innerHeight>=650&&matchMedia('(hover:hover) and (pointer:fine)').matches)return {cols:17,rows:11};
  // Laptops retain the wide, compact masthead format.
  return {cols:innerWidth>=1450?27:innerWidth>=1120?23:17,rows:11};
 }
 function resize(){
  const wanted=desiredMazeLayout();
  if(!player){cols=wanted.cols;rows=wanted.rows;}
  const stage=document.querySelector('.cosmic-stage');
  const bounds=stage?.getBoundingClientRect();
  // Fit both dimensions of the allocated playfield; the control dock owns
  // its own height and must never be pushed below the phone viewport.
  // In fullscreen the board frame may use the stage edge to edge (only
  // its own 6px of border/bezel is deducted); elsewhere keep the 10px
  // breathing room the page layout expects.
  const expandedFs=document.documentElement.classList.contains('cosmic-parent-expanded');
  // Round 10: fullscreen (and its cosmic-parent-expanded class) can land
  // AFTER the launch-frame reconcile above \u2014 e.g. iOS fallback
  // fullscreen committing a beat later. If the run is still fresh
  // (nothing collected yet), rebuild once with the width-first expanded
  // layout so the board's gold frame fills the screen width with
  // proportional height, exactly as a launch from inside fullscreen
  // would. Mid-run resizes never rebuild.
  if(expandedFs&&player&&phase==='playing'&&got===0&&performance.now()-levelStartedAt<6000){
   const wantedNow=desiredMazeLayout();
   if(wantedNow.cols!==cols||wantedNow.rows!==rows){
    init(lastCarry);phase='playing';running=true;veil.classList.add('hidden');
    positionShield();dismissLaunchPads();ui();
   }
  }
  const availableW=Math.max(1,(bounds?.width||innerWidth)-(expandedFs?6:10));
  const availableH=Math.max(1,(bounds?.height||innerHeight*.7)-(expandedFs?6:10));
  const portraitPhone=innerWidth<760&&innerHeight>=innerWidth;
  tile=portraitPhone
    ? Math.max(1,Math.floor(Math.min(availableW/cols,availableH/rows)*100)/100)
    : Math.max(9,Math.floor(Math.min(availableW/cols,availableH/rows)));
  const boardW=cols*tile,boardH=rows*tile;
  frame.style.width=(boardW+6)+'px';
  frame.style.height=(boardH+6)+'px';
  board.style.gridTemplateColumns=`repeat(${cols}, 1fr)`;
  board.style.gridTemplateRows=`repeat(${rows}, 1fr)`;
  if(player){
   position(player);for(const ent of entities)position(ent);
   positionExit();positionShield();positionBarrierSpans();
   for(const shot of enemyShots)positionEnemyShot(shot);
  }
 }
 function position(obj){
  if(!obj?.el)return;
  const dims=obj===player?[3.70,2.68]:obj.id==='jett'?[1.8225,1.6125]:
    obj.id==='chip'?[2.55,2.13]:[2.72,2.12];
  const cx=(obj.x+.5)*tile,cy=(obj.y+.5)*tile;
  // Player's painted footprint must NOT vary with position or movement pose.
  // Clipping at the outer border is preferable to the ship shrinking as it travels.
  const px=tile*dims[0],py=tile*dims[1];
  const x=cx-px/2,y=cy-py/2;
  obj.el.style.width=px+'px';obj.el.style.height=py+'px';
  obj.visualBounds={x,y,width:px,height:py};
  obj.el.style.transform=`translate3d(${x}px,${y}px,0)`;
  const art=obj.el.spriteArt;
  if(art){
    const dir=obj===player?aimFacing:obj.lastDir||'right';
    art.style.setProperty('--flip',dir==='left'?-1:1);
    art.style.setProperty('--bank',dir==='up'?'-6deg':dir==='down'?'5deg':'0deg');
  }
 }
 function movementArt(){
  // Consistent canonical craft for all four normal travel directions.
  // Direction is expressed by rotation/mirroring and engine motion, not
  // swapping unrelated images with different internal artwork sizes.
  return 'rosie-cruise';
 }
 function playerPose(dir,turn,now){
  if(!player||now<(player.actionUntil||0))return;
  setSprite(player,'rosie-cruise');
 }
 function playAttackPose(type){
  const sid=sessionId,attackToken=(player.attackToken||0)+1;
  player.attackToken=attackToken;
  player.actionUntil=performance.now()+460;
  setSprite(player,type==='laser'?'rosie-laser':'rosie-rocket');
  setTimeout(()=>{
   if(sid===sessionId&&player&&phase==='playing'&&player.attackToken===attackToken){
    player.actionUntil=0;setSprite(player,'rosie-cruise');
   }
  },470);
 }
 function setSprite(obj,name){
  if(name==='kitty'||name==='kitty-attack')name='kitty-hq';
  const art=obj?.el?.spriteArt;
  if(art&&art.dataset.asset!==name){art.src=asset(name);art.dataset.asset=name;}
 }
 function positionExit(){const el=$('cosmic-exit');if(el){el.style.width=tile*1.5+'px';el.style.height=tile*1.4+'px';el.style.left=((exitPos.x+.5)*tile-tile*.75)+'px';el.style.top=((exitPos.y+.5)*tile-tile*.7)+'px';}}
 function positionShield(now=performance.now()){
  const el=$('cosmic-shield');
  if(!player||!el)return;
  const active=phase==='playing'&&now<protectedUntil;
  const box=player.visualBounds;
  if(!box)return;
  // The oversized ship is clamped at maze edges; its shield must follow the rendered
  // ship, not the unclamped logical grid cell. Place the ring over its painted hull.
  // Keep the bubble wide enough for the ship, but use an elliptical profile so
  // its top and bottom are not severed near the maze's outer rows.
  const bubbleWidth=box.width*1.04,bubbleHeight=box.height*1.10;
  const cx=box.x+box.width*.49,cy=box.y+box.height*.51;
  const values={width:bubbleWidth+'px',height:bubbleHeight+'px',left:(cx-bubbleWidth/2)+'px',top:(cy-bubbleHeight/2)+'px'};
  for(const [key,value] of Object.entries(values))if(el.style[key]!==value)el.style[key]=value;
  el.classList.toggle('active',active);
 }
 function changeScene(next){
  const item=SCENES.find(o=>o.id===next)||SCENES[0];scene=item.id;
  board.dataset.scene=item.id;
  board.dataset.material=PARTITION_MATERIAL[item.id]||'deco';
  // Reskin the few long energy spans; never redraw or alter the collision maze.
  barrierSpans(item.id);setSectorArt(item.id);
  const app=$('cosmic-app');if(app)app.dataset.scene=item.id;
  const label=$('scene-name');if(label)label.textContent=item.name.split(' ')[0];
  const stage=LEVELS[level-1];
  $('level').textContent=`LEVEL ${level} / ${LEVELS.length} · ${stage.name}`;
  const kicker=$('stage-kicker');if(kicker)kicker.textContent=`THE HOUSE OF ROSIE · LEVEL ${level} / ${LEVELS.length} · ${stage.name}`;
  const alt=$('scene-description');if(alt)alt.textContent=`SCENERY: ${item.name}`;
 }
 function popup(text,p){const el=document.createElement('div');el.className='popup-message';el.textContent=text;el.style.left=`${(p.x+.2)*tile}px`;el.style.top=`${(p.y-.1)*tile}px`;board.append(el);setTimeout(()=>el.remove(),990);}
 function effect(type,p,size=1){const el=document.createElement('span');el.className=`effect ${type}`;el.style.left=((p.x+.5)*tile)+'px';el.style.top=((p.y+.5)*tile)+'px';el.style.width=(tile*size)+'px';el.style.height=(tile*size)+'px';if(type==='explosion')el.innerHTML=`<img src="${asset('explosion')}" alt="">`;board.append(el);setTimeout(()=>el.remove(),type==='explosion'?700:440);}
 function sound(freq=480,duration=.07,shape='sine'){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!sound.context)sound.context=new C();const ctx=sound.context,o=ctx.createOscillator(),g=ctx.createGain();o.type=shape;o.frequency.value=freq;g.gain.setValueAtTime(.035,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+duration);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+duration);}catch{}}
 function say(text){message.textContent=text;}
 function ui(){
 const boostButton=$('boost'),boostCount=$('boost-count'),boostActive=phase==='playing'&&performance.now()<boostUntil;
 if(boostButton){boostButton.disabled=phase!=='playing'||boostCharges===0||boostActive;boostButton.classList.toggle('active',boostActive);boostButton.setAttribute('aria-label',boostActive?'Boost active':`Activate boost - ${boostCharges} charges available`);}
 if(boostCount)boostCount.textContent=boostActive?'ACTIVE':`${boostCharges} / ${BOOST_MAX}`;
 const stageBadge=$('stage-badge');if(stageBadge)stageBadge.textContent=`${level} / ${LEVELS.length}`; $('score').textContent=String(score).padStart(5,'0');$('ammo').innerHTML=`${ammo} <i>/ 8</i>`;$('lives').innerHTML=lives?Array.from({length:lives},()=>`<img class="life-icon" src="${asset('life')}" alt="♥">`).join(''):'—';$('gathered').textContent=`${Math.min(got,target)} / ${target}`;$('fiends-left').textContent=3-deadCount;$('laser').disabled=ammo<1||phase!=='playing';$('rocket').disabled=ammo<2||phase!=='playing';updateFiendRadar();}
 function updateFiendRadar(){
  const count=$('fiend-scan-count');if(count)count.textContent=(3-deadCount)+' ACTIVE';
  for(const id of ['jett','chip','kitty']){
   const e=entities.find(x=>x.id===id);
   const root=$('fiend-track-'+id),label=$('fiend-hp-'+id),bar=$('fiend-bar-'+id);
   if(!root||!label||!bar||!e)continue;
   const down=!!e.killed||e.health<=0;
   root.classList.toggle('eliminated',down);
   root.setAttribute('aria-label',e.name+': '+(down?'defeated':Math.max(0,e.health)+' of '+e.hp+' health'));
   root.classList.toggle('damaged',!down&&e.health<e.hp);
   const hp=Math.max(0,e.health);
   label.textContent=down?'DEFEATED':hp+' / '+e.hp+' HP';
   bar.style.width=Math.round(hp/e.hp*100)+'%';
  }
 }
 function addSprite(name,x,y,css){
  if(name==='kitty')name='kitty-hq';
  const el=document.createElement('div');el.className=`sprite ${css}`;el.setAttribute('aria-hidden','true');
  const art=document.createElement('img');art.src=asset(name);art.alt='';art.draggable=false;art.className='sprite-art';art.dataset.asset=name;
  el.spriteArt=art;el.append(art);board.append(el);return el;
 }
 function addPickup(x,y,kind){
  if(!open(x,y)||itemAt.has(key(x,y)))return;
  const el=kind==='treat'||kind==='bone'||kind==='boost'?document.createElement('span'):document.createElement('img');
  el.className='pickup '+kind;el.setAttribute('aria-hidden','true');
  const images={rocket:'rocket-pickup',shield:'shield-pickup',cheese:'cheese',
    crate:'supply-crate',repair:'repair-station',gravity:'gravity-pad',mine:'mine-plasma',wormhole:'wormhole'};
  if(el.tagName==='IMG')el.src=asset(images[kind]||'cheese');
  cells[y][x].append(el);itemAt.set(key(x,y),{kind,el});
 }
 function populate(seed){const rnd=rand(seed+67);let floor=[];for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++)if(open(x,y))floor.push({x,y});
  const reserved=new Set([key(player.x,player.y),...entities.map(e=>key(e.x,e.y)),key(exitPos.x,exitPos.y)]);
  const options=floor.filter(p=>!reserved.has(key(p.x,p.y))&&dist(p,player)>2);
  options.sort(()=>rnd()-.5);let treatCount=0;
  for(const p of options){if(rnd()<.59){addPickup(p.x,p.y,'treat');treatCount++;}}
  if(treatCount<target){for(const p of options){if(treatCount>=target+6)break;if(!itemAt.has(key(p.x,p.y))){addPickup(p.x,p.y,'treat');treatCount++;}}}
  const special=options.filter(p=>!itemAt.has(key(p.x,p.y)));
  // Two rare fuel cores per stage; these are not weapon treats and do not alter biscuit goals.
  special.slice(0,2).forEach(p=>addPickup(p.x,p.y,'boost'));
  special.slice(2,7).forEach(p=>addPickup(p.x,p.y,'cheese'));
  special.slice(7,9).forEach(p=>addPickup(p.x,p.y,'bone'));
  special.slice(9,11).forEach(p=>addPickup(p.x,p.y,'shield'));
  special.slice(11,13).forEach(p=>addPickup(p.x,p.y,'rocket'));
  if(special[13])addPickup(special[13].x,special[13].y,'crate');
  if(special[14])addPickup(special[14].x,special[14].y,'repair');
  if(level>=2&&special[15])addPickup(special[15].x,special[15].y,'gravity');
  if(level>=2)special.slice(16,Math.min(16+Math.min(3,Math.floor(level/3)+1),special.length)).forEach(p=>addPickup(p.x,p.y,'mine'));
  if(level>=4){
    const p1=special[20],p2=special[21];
    if(p1&&p2){warpPoints=[p1,p2];addPickup(p1.x,p1.y,'wormhole');addPickup(p2.x,p2.y,'wormhole');}
  }
  if(level>=2){
   const wheelCells=special.slice(24).filter(p=>!itemAt.has(key(p.x,p.y))&&dist(p,player)>3).slice(0,Math.min(3,1+Math.floor(level/4)));
   for(const p of wheelCells){
    const el=document.createElement('img');el.className='cosmic-spike-wheel';el.src='/ember-drill/hazard-spike.webp';el.alt='';el.draggable=false;
    cells[p.y][p.x].append(el);spikeWheels.set(key(p.x,p.y),{...p,health:2,el});
   }
  }
 }
 const PARTITION_MATERIAL={
   nebula:'deco',meteor:'foundry',lunar:'lunar',crystal:'crystal',foundry:'foundry',
   derelict:'void',ice:'lunar',garden:'verdant',blackhole:'void',ruins:'crystal',
   'nebula-alt':'deco','meteor-alt':'foundry','lunar-alt':'lunar','lunar-alt2':'lunar',
   'arcade-nebula':'deco','arcade-lunar':'lunar','arcade-starship':'void','arcade-blackhole':'void'
 };
 function wallConnectivity(x,y){
   return ((y>0&&grid[y-1][x]===1)?1:0)
       | ((x<cols-1&&grid[y][x+1]===1)?2:0)
       | ((y<rows-1&&grid[y+1][x]===1)?4:0)
       | ((x>0&&grid[y][x-1]===1)?8:0);
 }
 // Connected architectural atlas remastered from approved real metal bulkhead,
 // vertical wall and junction artwork. 16 four-way connectivity masks, not random
 // standalone miniatures packed into individual cells.
 const BARRIER_KIND={nebula:0,meteor:2,lunar:3,crystal:4,foundry:1,
   derelict:2,ice:3,garden:0,blackhole:4,ruins:1,
   'nebula-alt':0,'meteor-alt':2,'lunar-alt':3,'lunar-alt2':3,
   'arcade-nebula':0,'arcade-lunar':3,'arcade-starship':2,'arcade-blackhole':4};
 const SECTOR_SETPIECE={nebula:1,meteor:6,lunar:0,crystal:5,foundry:2,
   derelict:3,ice:4,garden:1,blackhole:6,ruins:7,
   'nebula-alt':1,'meteor-alt':6,'lunar-alt':0,'lunar-alt2':0,
   'arcade-nebula':1,'arcade-lunar':0,'arcade-starship':3,'arcade-blackhole':6};
 function createBoard(){
  board.innerHTML='';itemAt.clear();cells=[];
  board.dataset.material=PARTITION_MATERIAL[LEVELS[level-1].scene]||'deco';
  const classic=typeof window.location?.search==='string'&&
    new URLSearchParams(window.location.search).get('classicWalls')==='1';
  board.dataset.wallArt=classic?'classic':'continuous';
  for(let y=0;y<rows;y++){
   const row=[];
   for(let x=0;x<cols;x++){
    const cell=document.createElement('div'),isWall=grid[y][x]===1;
    cell.className='cell '+(isWall?'wall partition-wall':'floor');
    if(isWall){
     const mask=wallConnectivity(x,y);
     cell.dataset.partition=String(mask);
     cell.style.setProperty('--partition-x',((mask%4)*100/3)+'%');
     cell.style.setProperty('--partition-y',(Math.floor(mask/4)*100/3)+'%');
     if(!classic){
      cell.classList.add('continuous-wall');
      const art=document.createElement('span');
      art.className='connected-wall-art';art.setAttribute('aria-hidden','true');
      art.style.backgroundPosition=`${(mask%4)*100/3}% ${Math.floor(mask/4)*100/3}%`;
      cell.append(art);
     }
    }
    board.append(cell);row.push(cell);
   }
   cells.push(row);
  }
  const e=document.createElement('img');e.id='cosmic-exit';e.className='exit locked';
  e.src=asset('cosmic-exit-new');e.alt='Exit portal';board.append(e);positionExit();
 }
 function barrierSpans(sceneId){
  const old=Array.from(board.children).filter(el=>el.classList?.contains('barrier-span'));
  old.forEach(el=>el.remove());
  barriers=[];
  if(board.dataset.wallArt!=='continuous')return;
  const candidates=[];
  function offer(axis,x,y,len){
    if(len<2)return;
    // Only expose a special barrier when at least one lengthwise side faces a corridor.
    let exposed=0,decor=0;
    for(let i=0;i<len;i++){
     const px=axis==='h'?x+i:x,py=axis==='v'?y+i:y;
     const a=axis==='h'?{x:px,y:py-1}:{x:px-1,y:py};
     const b=axis==='h'?{x:px,y:py+1}:{x:px+1,y:py};
     if(open(a.x,a.y)||open(b.x,b.y))exposed++;
     if(Array.from(cells[py]?.[px]?.children||[]).some(el=>el.classList?.contains('environment-prop')))decor++;
    }
    if(exposed<Math.ceil(len*.5)||decor)return;
    const length=Math.min(4,len),start=Math.floor((len-length)/2);
    const xx=x+(axis==='h'?start:0),yy=y+(axis==='v'?start:0);
    candidates.push({axis,x:xx,y:yy,len:length,
      rank:(xx*47+yy*71+level*31+(axis==='h'?13:41))%113+length*9});
  }
  for(let y=1;y<rows-1;y++){
   let x=1;while(x<cols-1){
    if(grid[y][x]!==1){x++;continue;}
    const start=x;while(x<cols-1&&grid[y][x]===1)x++;
    offer('h',start,y,x-start);
   }
  }
  for(let x=1;x<cols-1;x++){
   let y=1;while(y<rows-1){
    if(grid[y][x]!==1){y++;continue;}
    const start=y;while(y<rows-1&&grid[y][x]===1)y++;
    offer('v',x,start,y-start);
   }
  }
  candidates.sort((a,b)=>b.rank-a.rank);
  const used=new Set(),limit=Math.max(2,Math.min(4,Math.floor(cols*rows/70)));
  let selected=0;
  for(const span of candidates){
    if(selected>=limit)break;
    const keys=Array.from({length:span.len},(_,i)=>key(span.x+(span.axis==='h'?i:0),span.y+(span.axis==='v'?i:0)));
    if(keys.some(k=>used.has(k)))continue;
    keys.forEach(k=>used.add(k));
    const el=document.createElement('span');el.className='barrier-span';
    el.setAttribute('aria-hidden','true');
    el.dataset.axis=span.axis;el.dataset.x=span.x;el.dataset.y=span.y;el.dataset.len=span.len;
    const kind=BARRIER_KIND[sceneId]??0;
    el.dataset.kind=kind;
    el.style.backgroundPosition=`${kind*25}% 50%`;
    board.append(el);selected++;
    // Register the span as a destructible spike barrier (HP 2).
    const barrierCells=keys.map(k=>{const[cx,cy]=k.split(',').map(Number);return{x:cx,y:cy};});
    const barrier={id:++barrierSeq,cells:barrierCells,hp:BARRIER_MAX_HP,maxHp:BARRIER_MAX_HP,el};
    el.dataset.barrierId=String(barrier.id);el.dataset.hp=String(barrier.hp);
    barriers.push(barrier);
  }
  positionBarrierSpans();
 }
 function barrierAt(x,y){
  return barriers.find(b=>b.hp>0&&b.cells.some(c=>c.x===x&&c.y===y))||null;
 }
 // Round 10: spike barrier damage. Laser = 1, missile = 2, HP = 2, so the
 // barrier falls to exactly 2 laser hits or 1 missile hit. The first laser
 // hit leaves a visible cracked state; destruction opens the wall cells
 // the span covered, so the barrier is a real obstacle, not decoration.
 function damageBarrier(barrier,power,at){
  if(!barrier||barrier.hp<=0)return false;
  barrier.hp=Math.max(0,barrier.hp-power);
  barrier.el.dataset.hp=String(barrier.hp);
  const hitPos=at||barrier.cells[0];
  effect('spark',hitPos,1.6);sound(power>=2?150:420,power>=2?.18:.09,'sawtooth');
  for(const c of barrier.cells){
    const wall=cells[c.y]?.[c.x];
    if(wall){wall.classList.add('barrier-struck');setTimeout(()=>wall.classList.remove('barrier-struck'),310);}
  }
  if(barrier.hp<=0){
    effect('explosion',hitPos,2.6);
    for(const c of barrier.cells){
      grid[c.y][c.x]=0;
      const cell=cells[c.y]?.[c.x];
      if(cell){
        cell.classList.remove('wall','partition-wall','continuous-wall','barrier-struck');
        cell.classList.add('floor');
        cell.querySelector('.connected-wall-art')?.remove();
        cell.querySelector('.environment-prop')?.remove();
      }
    }
    barrier.el.classList.add('barrier-destroyed');
    setTimeout(()=>barrier.el?.remove(),240);
    barriers=barriers.filter(b=>b!==barrier);
    popup('BARRIER DOWN!',hitPos);
    say('Spike barrier destroyed — the way is open!');
    score+=40;ui();
  }else{
    barrier.el.classList.add('barrier-damaged');
    popup('BARRIER CRACKED',hitPos);
    say('Spike barrier cracked — one more laser hit, or a missile, will destroy it.');
  }
  return true;
 }
 function positionBarrierSpans(){
  for(const el of Array.from(board.children).filter(e=>e.classList?.contains('barrier-span'))){
    const vertical=el.dataset.axis==='v',x=Number(el.dataset.x),y=Number(el.dataset.y),len=Number(el.dataset.len);
    el.style.left=((x+(vertical?.5:len/2))*tile)+'px';
    el.style.top=((y+(vertical?len/2:.5))*tile)+'px';
    el.style.width=(len*tile)+'px';
    el.style.height=(tile*.89)+'px';
    el.style.transform=`translate(-50%,-50%) rotate(${vertical?90:0}deg)`;
  }
 }
 function setSectorArt(sceneId){
  const setpiece=$('sector-setpiece'),label=$('sector-art-label');
  const idx=SECTOR_SETPIECE[sceneId]??1;
  if(setpiece)setpiece.style.backgroundPosition=`${(idx%4)*100/3}% ${Math.floor(idx/4)*100}%`;
  const item=SCENES.find(x=>x.id===sceneId);
  if(label)label.textContent=(item?.name||sceneId).toUpperCase();
 }
 function placeLaunchArt(p,kind){
  const cell=cells[p.y]?.[p.x];if(!cell)return;
  const img=document.createElement('img');
  img.className='launch-art launch-'+kind;
  img.src=asset(({jett:'spawn-jett',chip:'spawn-chip',kitty:'spawn-kitty',rosie:'gravity-pad'})[kind]||'fiend-spawn');img.alt='';img.draggable=false;
  img.setAttribute('aria-hidden','true');cell.append(img);
 }
 function dismissLaunchPads(){
   const sid=sessionId,launchCells=[];
   for(const row of cells)for(const cell of row){
     if(!cell.classList.contains('captain-launch-pad')&&!cell.classList.contains('fiend-launch-pad'))continue;
     launchCells.push(cell);cell.classList.add('launch-fading');
   }
   setTimeout(()=>{
     if(sessionId!==sid)return;
     for(const cell of launchCells){
       for(const child of Array.from(cell.children)){
         if(child.classList?.contains('launch-art'))child.remove();
       }
       cell.classList.remove('launch-fading','captain-launch-pad','fiend-launch-pad',
         'kitty-hangar','chip-hangar','jett-hangar');
     }
   },820);
 }
 const DECOR={
  nebula:['beacon','reactor-cyan'],meteor:['hazard-molten','meteor-flame','debris-satellite'],
  lunar:['mining-drill','reactor-cyan','barrier-cyan'],crystal:['obstacle-crystal','turret-prism'],
  foundry:['hazard-molten','reactor-cyan','hazard-gate','mining-drill'],
  derelict:['debris-satellite','sentry-gold','barrier-cyan'],
  ice:['obstacle-crystal','barrier-cyan','beacon'],
  garden:['beacon','reactor-cyan'],blackhole:['turret-prism','sentry-gold','reactor-cyan'],
  ruins:['obstacle-crystal','beacon','hazard-gate'],
  'arcade-nebula':['beacon','reactor-cyan'],
  'arcade-lunar':['mining-drill','reactor-cyan','barrier-cyan'],
  'arcade-starship':['debris-satellite','sentry-gold'],
  'arcade-blackhole':['turret-prism','reactor-cyan']
 };
 function decorateEnvironment(seed){
  const art=DECOR[LEVELS[level-1].scene]||[];
  if(!art.length)return;
  const rnd=rand(seed+9021),spots=[];
  for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
    if(grid[y][x]!==1||dist({x,y},player.spawn)<3||dist({x,y},exitPos)<2)continue;
    if(entities.some(e=>dist({x,y},e.spawn)<2))continue;
    spots.push({x,y});
  }
  spots.sort(()=>rnd()-.5);
  const count=Math.min(spots.length,Math.max(1,Math.floor(cols*rows/125)));
  for(let i=0;i<count;i++){
    const p=spots[i],img=document.createElement('img');
    img.className='environment-prop';img.src=asset(art[i%art.length]);
    img.alt='';img.draggable=false;img.setAttribute('aria-hidden','true');
    img.style.setProperty('--prop-turn',((i%4)*90)+'deg');
    cells[p.y][p.x].append(img);
  }
 }
 function selectVictoryScene(nextIndex){
  const scenes=VICTORY_STAGES[level-1]||[];
  if(!scenes.length)return;
  victorySceneIndex=((nextIndex%scenes.length)+scenes.length)%scenes.length;
  const img=$('victory-image'),name=scenes[victorySceneIndex];
  if(img){
   // Lazy-load just the scene being viewed; never crop the square composition.
   img.src=asset('victories/'+name);
   img.alt=`Captain Rosie triumphs in ${LEVELS[level-1].name.toLowerCase()}, approved illustration ${victorySceneIndex+1} of ${scenes.length}`;
  }
  const nav=$('victory-nav');
  if(nav)nav.hidden=scenes.length<=1;
  const count=$('victory-scene-count');
  if(count)count.textContent=`SCENE ${victorySceneIndex+1} OF ${scenes.length}`;
 }
 function presentVictory(status,buttonText){
  if(!victoryOverlay)return;
  victorySceneIndex=0;
  victoryOverlay.hidden=false;
  victoryOverlay.dataset.stage=String(level);
  $('victory-stage').textContent=`THE HOUSE OF ROSIE · SECTOR ${level} / ${LEVELS.length}`;
  $('victory-title').textContent=status==='win'?'COSMIC ODYSSEY COMPLETE':LEVELS[level-1].name;
  $('victory-summary').textContent=status==='win'
   ?'Captain Rosie has prevailed. The Fiends have been brought to justice.'
   :'The Fiends are defeated. Another sector secured.';
  $('victory-continue').textContent=buttonText;
  selectVictoryScene(0);
  $('victory-continue').focus({preventScroll:true});
 }
 function syncMissionGrid(){const g=$('mission-grid'),s=$('stage-select');if(!g||!s)return;const v=String(s.value||'1');g.querySelectorAll('button').forEach(b=>b.classList.toggle('selected',b.dataset.level===v));}
 function enter(status,text,buttonText){
  if(status==='paused')pausedAt=performance.now();
  phase=status;running=false;heldDir=null;gamepadDir=null;pressedKeys.clear();pendingStep=false;
   veil.dataset.phase=status;
   veil.classList.toggle('has-pause-menu',status==='paused');
   veil.classList.remove('selecting-sector');
   if($('cosmic-pause-menu'))$('cosmic-pause-menu').hidden=status!=='paused';
   if(status==='start'){
     document.querySelectorAll('.fiend-flip-card').forEach(card=>{
       card.classList.remove('is-flipped');
       card.setAttribute('aria-pressed','false');
       const name=({rosie:'Captain Rosie',jett:'Jett Scroundrel',kitty:'Kitty Xenovese',chip:'Chip Scurrio'})[card.dataset.fiend]||'Fiend';
       card.setAttribute('aria-label','Enlarge '+name+' character card');
     });
   }else{
     const dock=$('mission-launcher');
     if(dock){dock.style.left='';dock.style.top='';dock.style.right='';dock.style.bottom='';dock.style.transform='';}
   }
  if(aimPreview?.el)aimPreview.el.classList.remove('targetable');aimPreview=null;
  const victorious=status==='level-clear'||status==='win';
  veil.classList.toggle('hidden',victorious);
  if(victoryOverlay)victoryOverlay.hidden=!victorious;
  $('veil-title').textContent=status==='win'?'ODYSSEY COMPLETE':
    status==='level-clear'?LEVELS[level-1].name+' CLEARED':
    status==='lose'?'MISSION FAILED':
    status==='paused'?'MISSION PAUSED':'COSMIC ODYSSEY';
  const title=$('mission-crest');if(title)title.textContent=status==='level-clear'?
    `✦ STAGE ${level+1} UNLOCKED · ${LEVELS[level]?.name||'ODYSSEY'} ✦`:
    `✦ LEVEL ${level} / ${LEVELS.length} · ${LEVELS[level-1].tagline} ✦`;
  $('veil-msg').textContent=text;$('start').textContent=buttonText;
  if(status==='paused')requestAnimationFrame(()=>$('pause-play').focus({preventScroll:true}));
  const select=$('stage-select'),picker=document.querySelector('.mission-level-picker');
  if(select&&status==='level-clear')select.value=String(Math.min(level+1,LEVELS.length));
  else if(select&&status==='lose')select.value=String(level);
  else if(select&&status==='win')select.value='1';
  if(picker)picker.style.display=(status==='paused'||status==='level-clear')?'none':'flex';
  syncMissionGrid();
  if(victorious)presentVictory(status,buttonText);
  if(status!=='start')musicPlay(status);
  ui();
 }
 function init(carry=false){const layout=desiredMazeLayout();cols=layout.cols;rows=layout.rows;
  if(!carry){score=0;ammo=0;boostCharges=0;}lives=3;boostUntil=0;
  preloadArt('scene-'+LEVELS[level-1].scene, ...(LEVELS[level]?['scene-'+LEVELS[level].scene]:[]));
  // Prime only the primary approved victory illustration for the current sector.
  if(VICTORY_STAGES[level-1]?.[0])preloadArt('victories/'+VICTORY_STAGES[level-1][0]);
  target=LEVELS[level-1].target;got=0;deadCount=0;enemyShots=[];spikeWheels=new Map();warpPoints=[];warpCooldown=0;aimPreview=null;lastFacing='right';wantFacing='right';aimFacing='right';independentAim=false;protectedUntil=0;slowUntil=0;lastTick=0;nextMoveAt=0;heldDir=null;pendingStep=false;pendingUntil=0;pressedKeys.clear();sessionId++;entities=[];player=null;
  maze(LEVELS[level-1].seed+level*19+cols);const cy=rows-2,cx=(Math.floor(cols/2)|1);const spawn=nearestOpen({x:cx,y:cy});exitPos=nearestOpen({x:cx,y:1});
  const spots=[{x:1,y:1},{x:cols-2,y:1},{x:cols-2,y:rows-4}].map(nearestOpen);
  // Mitchell (2026-11-26): a little more breathing room at the start — no
  // Fiend begins close to Rosie's launch pad, Kitty least of all. A spot
  // that lands too near is moved to the closest open cell that keeps the
  // minimum distance, preferring its own corner of the maze.
  const FIEND_MIN_DIST=[6,6,9];
  for(let i=0;i<spots.length;i++){
   if(dist(spots[i],spawn)>=FIEND_MIN_DIST[i])continue;
   let best=null,bestScore=Infinity;
   for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
    if(!open(x,y))continue;
    const dP=dist({x,y},spawn);if(dP<FIEND_MIN_DIST[i])continue;
    if(spots.some((s,j)=>j!==i&&s.x===x&&s.y===y))continue;
    const score=dist({x,y},spots[i])-dP*.01;
    if(score<bestScore){bestScore=score;best={x,y};}
   }
   if(best)spots[i]=best;
  }
  player={x:spawn.x,y:spawn.y,spawn,straightSteps:0,actionUntil:0,attackToken:0,lastMoveAt:0};entities=ENEMY_INFO.map((a,i)=>({...a,speed:Math.round(a.speed*LEVELS[level-1].speed),spawn:spots[i],x:spots[i].x,y:spots[i].y,health:a.hp,next:0,until:0,patrolIndex:0,hits:0,killed:false,el:null}));
  createBoard();
  // Reuse the existing decorative circuitry to identify launch and Fiend hangars.
  cells[spawn.y][spawn.x].classList.add('captain-launch-pad');
  spots.forEach((p,i)=>cells[p.y][p.x].classList.add('fiend-launch-pad',i===2?'kitty-hangar':i===1?'chip-hangar':'jett-hangar'));
  placeLaunchArt(spawn,'rosie');
  spots.forEach((p,i)=>placeLaunchArt(p,['jett','chip','kitty'][i]));
  decorateEnvironment(3700+level*227);
  player.el=addSprite('rosie-cruise',player.x,player.y,'rosie');
  for(const e of entities)e.el=addSprite(e.id,e.x,e.y,'fiend '+e.id);
  populate(310+level*37);const patrols=[[],[]];for(const [i,e] of entities.entries()){
   if(i===2)continue;const nearby=[...itemAt.keys()].filter(k=>itemAt.get(k).kind==='treat').map(k=>{const[x,y]=k.split(',').map(Number);return{x,y};}).filter(p=>dist(p,e.spawn)<Math.max(9,cols*.7));
   nearby.sort((a,b)=>Math.atan2(a.y-e.y,a.x-e.x)-Math.atan2(b.y-e.y,b.x-e.x));
   const picks=nearby.filter((p,j)=>j%Math.max(1,Math.floor(nearby.length/5))===0).slice(0,5);
   e.patrol=picks.length?picks:[e.spawn,player.spawn];if(i===1)e.patrol.reverse();
  }
  const aura=document.createElement('img');aura.id='cosmic-shield';aura.className='shield-aura';aura.src=asset('shield');aura.alt='';aura.draggable=false;board.append(aura);
  changeScene(LEVELS[level-1].scene);resize();for(const e of entities)position(e);position(player);positionShield();ui();}
 function start(){
  // Present in the parent document so the embedded game cannot clip the briefing.
  let briefing=window.RosieBriefing;
  try{if(window.parent!==window && window.parent.RosieBriefing)briefing=window.parent.RosieBriefing;}catch(_){}
  if(phase==='start' && briefing?.present('cosmic',start))return;
  // Request parent arcade fullscreen directly from the launch click,
  // including the iPhone fixed-viewport fallback. New-tab mode is unchanged.
  try{
    if(window.parent && window.parent!==window){
      window.parent.dispatchEvent(new window.parent.CustomEvent("rosieverse:captain-start",{
        detail:{variant:"cosmic"}
      }));
    }else if(document.fullscreenEnabled && !document.fullscreenElement){
      const result=document.documentElement.requestFullscreen?.();
      result?.catch?.(()=>{});
    }
  }catch(_){}
  if(victoryOverlay)victoryOverlay.hidden=true;
  veil.classList.remove('has-pause-menu','selecting-sector');
  if($('cosmic-pause-menu'))$('cosmic-pause-menu').hidden=true;
  if(phase==='paused'){
    const delta=performance.now()-pausedAt;protectedUntil+=delta;slowUntil+=delta;if(boostUntil>pausedAt)boostUntil+=delta;
    for(const e of entities){e.next+=delta;if(e.nextAttack)e.nextAttack+=delta;}for(const shot of enemyShots)shot.stepAt+=delta;
    nextMoveAt=performance.now();phase='playing';running=true;veil.classList.add('hidden');
     musicPlay('playing');
    positionShield();say('Resume course.');return;
  }
  const carry=phase==='level-clear'&&level<LEVELS.length;
  const chosen=Number($('stage-select')?.value||1);
  level=carry?level+1:Math.max(1,Math.min(LEVELS.length,Number.isFinite(chosen)?chosen:1));
  lastCarry=carry;levelStartedAt=performance.now();
  init(carry);
  // Opening grace: Fiends hold their hangars briefly after launch so the
  // player gets a clean first move — Kitty, the chaser, waits longest.
  fiendGraceUntil={jett:performance.now()+800,chip:performance.now()+800,kitty:performance.now()+1700};
  phase='playing';running=true;
  musicPlay('playing');
   protectedUntil=performance.now()+2200;
  veil.classList.add('hidden');positionShield();dismissLaunchPads();
  say(`${LEVELS[level-1].name}! Collect biscuits, defeat the Fiends, and escape.`);
  sound(carry?880:670,.17);ui();
  // The parent's iPhone fullscreen state commits after this click handler.
  // Reconcile the fresh board once the final playfield dimensions are known.
  const launchSession=sessionId;
  requestAnimationFrame(()=>{
   if(sessionId!==launchSession||phase!=='playing'||got!==0)return;
   const layout=desiredMazeLayout();
   if(layout.cols===cols&&layout.rows===rows){resize();return;}
   init(carry);phase='playing';running=true;protectedUntil=performance.now()+2200;
   veil.classList.add('hidden');positionShield();dismissLaunchPads();ui();
  });
 }
 function pause(){if(phase==='playing')enter('paused','Your mission is safely paused. Resume whenever ready.','RESUME MISSION');else if(phase==='paused')start();}
 function pick(){
  const k=key(player.x,player.y),item=itemAt.get(k);if(!item)return;
  const now=performance.now(),p={x:player.x,y:player.y};
  if(item.kind!=='wormhole'){itemAt.delete(k);item.el.remove();}
  switch(item.kind){
   case'treat':got++;ammo=Math.min(8,ammo+1);score+=10;sound(720,.045);break;
   case'cheese':ammo=Math.min(8,ammo+2);score+=50;slowUntil=now+5200;popup('CHEESE +2',p);sound(960,.14);break;
   case'bone':ammo=Math.min(8,ammo+3);score+=75;protectedUntil=now+3900;popup('GOLDEN BONE +3',p);sound(1120,.16);break;
   case'rocket':ammo=Math.min(8,ammo+2);score+=25;popup('ROCKET +2',p);sound(840,.1);break;
   case'shield':protectedUntil=now+5500;popup('SHIELD!',p);sound(930,.13);break;
   case'crate':ammo=Math.min(8,ammo+3);score+=50;effect('spark',p,1.3);popup('SUPPLIES +3',p);sound(840,.14);break;
   case'repair':
     if(lives<3){lives++;popup('HULL REPAIRED',p);}
     else{protectedUntil=Math.max(protectedUntil,now+2600);popup('REPAIR SHIELD',p);}
     score+=60;effect('spark',p,1.6);sound(910,.16);break;
   case'boost':
     boostCharges=Math.min(BOOST_MAX,boostCharges+1);score+=35;
     effect('spark',p,1.4);popup('BOOST CORE +1',p);sound(1120,.14);break;
   case'gravity':
     protectedUntil=Math.max(protectedUntil,now+4200);ammo=Math.min(8,ammo+1);
     effect('spark',p,1.4);popup('GRAVITY BOOST!',p);sound(1100,.2);break;
   case'mine':
     effect('explosion',p,2.3);sound(150,.21,'sawtooth');
     if(now<protectedUntil)popup('MINE SHIELDED',p);
     else damage({name:'a plasma mine'});
     break;
   case'wormhole':
     if(now<warpCooldown||warpPoints.length!==2)break;
     const destination=warpPoints.find(o=>o.x!==p.x||o.y!==p.y);
     if(destination){
       warpCooldown=now+1200;protectedUntil=Math.max(protectedUntil,now+1250);
       effect('spark',p,2);
       player.x=destination.x;player.y=destination.y;
       position(player);positionShield();effect('spark',destination,2);
       popup('WORMHOLE!',destination);score+=20;sound(760,.16);
     }
     break;
  }
  ui();positionShield();
  if(got>=target&&deadCount===3){
    $('cosmic-exit').classList.remove('locked');
    $('cosmic-exit').classList.add('open');
    say(level<LEVELS.length?`Portal open! Next: ${LEVELS[level].name}.`:'Final portal open!');
  }
 }
 // One controller owns all movement. A quick tap moves one tile; holding a key/pad repeats at STEP_MS.
 function canStep(dir){const v=DIRS[dir];return !!v&&open(player.x+v[0],player.y+v[1]);}
 function advance(now,requested=wantFacing){
  if(phase!=='playing'||now<nextMoveAt)return false;
  let dir=requested;
  // Turn buffering: keep gliding forward when a requested turn becomes available farther ahead.
  if(!canStep(dir)){
    if(heldDir&&dir!==lastFacing&&canStep(lastFacing))dir=lastFacing;
    else return false;
  }
  const vec=DIRS[dir],nx=player.x+vec[0],ny=player.y+vec[1];
  if(!open(nx,ny))return false;
  const changedDirection=lastFacing!==dir;
  player.straightSteps=changedDirection?0:(player.straightSteps||0)+1;
  nextMoveAt=now+(now<boostUntil?BOOST_STEP_MS:STEP_MS);lastFacing=dir;
  if(!independentAim)aimFacing=dir;
  player.x=nx;player.y=ny;player.lastMoveAt=now;
  if(spikeWheels.has(key(nx,ny)))damage({name:'a spike wheel'});
  player.el.style.setProperty('--step-ms',now<boostUntil?'92ms':'165ms');
  playerPose(dir,changedDirection,now);
  position(player);positionShield();pick();collide();checkPlayerShots(performance.now());updateAimPreview();
  if(player.x===exitPos.x&&player.y===exitPos.y){
    if(got>=target&&deadCount===3){completeLevel();}
    else say(`Portal locked: ${Math.max(0,target-got)} biscuits and ${3-deadCount} Fiends remaining.`);
  }
  return true;
 }
 function completeLevel(){
  if(level<LEVELS.length){
    score+=650;enter('level-clear',`${LEVELS[level-1].name} cleared! Hull fully restored; charge and score carry forward to ${LEVELS[level].name}. Prepare for a new environment.`,`ENTER ${LEVELS[level].name}`);
  }else{
    score+=1500;enter('win','Ten cosmic sectors secured! Captain Rosie defeated the Fiends and completed the Odyssey.','PLAY AGAIN');
  }
  sound(1400,.35);ui();
 }
 function activateBoost(){
  if(phase!=='playing'||boostCharges<1||performance.now()<boostUntil)return;
  const now=performance.now();
  boostCharges--;boostUntil=now+BOOST_DURATION_MS;
  // First subsequent tile starts promptly, but still passes through normal wall/collision checks.
  nextMoveAt=Math.min(nextMoveAt,now+BOOST_STEP_MS);
  player.el.classList.add('boosting');
  player.el.style.setProperty('--step-ms','105ms');
  if(now>=player.actionUntil)setSprite(player,'rosie-boost');
  effect('spark',player,2.1);popup('TURBO BOOST!',player);
  say('Turbo Boost: faster flight for 2.2 seconds. Walls and Fiends still count!');
  sound(1200,.16,'sawtooth');ui();
 }
 function endBoost(){
  boostUntil=0;
  if(!player)return;
  player.el.classList.remove('boosting');
  player.el.style.setProperty('--step-ms','165ms');
  if(phase==='playing'&&performance.now()>=(player.actionUntil||0))setSprite(player,'rosie-cruise');
  ui();
 }
 function requestMove(dir){
  if(phase!=='playing'||!DIRS[dir])return;
  const now=performance.now();wantFacing=dir;pendingStep=true;pendingUntil=now+Math.max(400,STEP_MS*2);
  if(advance(now,dir))pendingStep=false;
 }
 function damage(e){const now=performance.now();if(now<protectedUntil)return;protectedUntil=now+2300;positionShield(now);lives--;player.attackToken=(player.attackToken||0)+1;player.actionUntil=now+610;setSprite(player,'rosie-damage');const hurtSession=sessionId;setTimeout(()=>{if(hurtSession===sessionId&&player){player.actionUntil=0;setSprite(player,movementArt(lastFacing,false));}},570);player.el.classList.add('hurt');setTimeout(()=>player?.el?.classList.remove('hurt'),800);effect('spark',player,2.5);sound(140,.24,'sawtooth');popup('-1 HULL',player);if(!lives){enter('lose',`Rosie collected ${got} biscuits and defeated ${deadCount} Fiends. Try a different route and keep your ammunition for Kitty.`,'RETRY MISSION');return;}
  position(player);positionShield();updateAimPreview();say(`Collision with ${e.name}! Briefly invulnerable.`);ui();}
 function collide(){for(const e of entities)if(!e.killed&&e.health>0&&e.x===player.x&&e.y===player.y){damage(e);break;}}
 function overlappingFiend(){
  if(!player)return null;
  const p=player.visualBounds;
  return entities.filter(e=>{
    if(e.killed||e.health<=0)return false;
    if(e.x===player.x&&e.y===player.y)return true;
    const b=e.visualBounds;
    if(!p||!b)return false;
    const overlapX=Math.min(p.x+p.width,b.x+b.width)-Math.max(p.x,b.x);
    const overlapY=Math.min(p.y+p.height,b.y+b.height)-Math.max(p.y,b.y);
    // Require a meaningful painted footprint overlap, not a touching shadow.
    return overlapX>tile*.32&&overlapY>tile*.32;
  }).sort((a,b)=>dist(a,player)-dist(b,player))[0]||null;
 }
 function forwardRay(origin,facing){
  // Strict cardinal corridor: no diagonal snapping, wall penetration or corner shots.
  const [dx,dy]=DIRS[facing]||DIRS.right;
  let x=origin.x,y=origin.y;const tiles=[];let wallHit=null;
  for(let i=0;i<Math.max(cols,rows);i++){
    x+=dx;y+=dy;
    if(!open(x,y)){if(inside(x,y))wallHit={x,y};break;}
    tiles.push({x,y});
  }
  const firstTarget=tiles.map(p=>({enemy:entities.find(e=>!e.killed&&e.health>0&&e.x===p.x&&e.y===p.y),wheel:spikeWheels.get(key(p.x,p.y))})).find(p=>p.enemy||p.wheel);
  const enemy=firstTarget?.enemy||null,wheel=firstTarget?.wheel||null;
  // A spike barrier on the first wall in the lane is a valid target when
  // no Fiend stands in front of it.
  const barrier=!firstTarget&&wallHit?barrierAt(wallHit.x,wallHit.y):null;
  return {tiles,enemy,wheel,wallHit,barrier,impact:enemy?{x:enemy.x,y:enemy.y}:wheel?{x:wheel.x,y:wheel.y}:barrier?{...wallHit}:tiles.at(-1)||{x:origin.x,y:origin.y}};
 }
 function damageWheel(wheel,power){
  if(!wheel||!spikeWheels.has(key(wheel.x,wheel.y)))return;
  wheel.health-=power;wheel.el.classList.add('is-hit');
  setTimeout(()=>wheel.el?.classList.remove('is-hit'),240);
  if(wheel.health>0)return;
  spikeWheels.delete(key(wheel.x,wheel.y));wheel.el.classList.add('is-broken');
  effect('explosion',wheel,1.5);popup('+75 WHEEL',wheel);score+=75;ui();
  setTimeout(()=>wheel.el?.remove(),450);
 }
 function acquireDirectionalTarget(origin,facing){return forwardRay(origin,facing).enemy;}
 function updateAimPreview(){
  const target=phase==='playing'&&ammo>0&&player?(overlappingFiend()||acquireDirectionalTarget(player,aimFacing)):null;
  if(aimPreview!==target){
    if(aimPreview?.el)aimPreview.el.classList.remove('targetable');
    aimPreview=target;
    if(target?.el)target.el.classList.add('targetable');
  }
  const el=$('aim-indicator');
  if(el){
    const label=target?`LOCK: ${target.name.split(' ')[0].toUpperCase()}`:`AIM: ${aimFacing.toUpperCase()}`;
    if(el.textContent!==label)el.textContent=label;
    el.classList.toggle('locked',!!target);
  }
 }
 function fire(type){
  if(phase!=='playing')return;
  const cost=type==='laser'?1:2;
  if(ammo<cost){say(`Need ${cost} treat${cost>1?'s':''} to fire ${type}.`);sound(180,.04);return;}
  const origin={x:player.x,y:player.y};
  const closeTarget=overlappingFiend();
  if(closeTarget){
    // Point-blank strikes take priority regardless of facing direction or
    // a wall beyond Rosie's spacecraft. The hit is immediate and deterministic.
    ammo-=cost;ui();playAttackPose(type);
    effect('muzzle',player,1.15);
    effect(type==='rocket'?'explosion':'spark',closeTarget,type==='rocket'?2.9:2.2);
    sound(type==='rocket'?160:710,type==='rocket'?.17:.11,type==='rocket'?'sawtooth':'square');
    hit(closeTarget,type==='rocket'?2:1);
    say(`POINT-BLANK ${type.toUpperCase()} HIT: ${closeTarget.name}`);
    updateAimPreview();
    return;
  }
  const shot=forwardRay(origin,aimFacing);
  if(!shot.tiles.length){
    const [dx,dy]=DIRS[aimFacing],wx=origin.x+dx,wy=origin.y+dy;
    if(inside(wx,wy)&&grid[wy][wx]===1){
      // Point-blank spike barrier: the shot lands on the barrier itself.
      if(shot.barrier){
        ammo-=cost;ui();playAttackPose(type);
        effect('muzzle',player,1.15);
        damageBarrier(shot.barrier,type==='rocket'?MISSILE_DAMAGE:LASER_DAMAGE,{x:wx,y:wy});
        updateAimPreview();return;
      }
      const wall=cells[wy]?.[wx];if(wall){
        wall.classList.add('barrier-struck');
        setTimeout(()=>wall.classList.remove('barrier-struck'),310);
      }
      effect('spark',{x:wx,y:wy},1.1);
    }
    say('A wall blocks the firing lane. Turn toward an open corridor.');
    sound(180,.045);updateAimPreview();return;
  }
  ammo-=cost;ui();playAttackPose(type);
  const {enemy:victim,wheel,impact}=shot;
  const fireAngle=aimFacing==='left'?180:aimFacing==='up'?-90:aimFacing==='down'?90:0;
  const travelTiles=dist(origin,impact);
  const [dx,dy]=DIRS[aimFacing];
  const muzzleOffset=Math.min(.75,travelTiles*.4);
  const muzzle={x:origin.x+dx*muzzleOffset,y:origin.y+dy*muzzleOffset};
  const nozzleX=(muzzle.x+.5)*tile,nozzleY=(muzzle.y+.5)*tile;
  const travelPx=Math.max(tile*.18,(travelTiles-muzzleOffset)*tile);
  if(victim)say(`${type==='laser'?'Laser':'Rocket'} locked: ${victim.name}`);
  else if(shot.barrier)say(`${type==='laser'?'Laser':'Rocket'} fired ${aimFacing} — spike barrier in the lane.`);
  else say(`${type==='laser'?'Laser':'Rocket'} fired ${aimFacing}. No Fiend in the firing lane.`);
  if(victim){
    const shotSession=sessionId;
    victim.el.classList.add('auto-locked');
    setTimeout(()=>{if(sessionId===shotSession)victim.el?.classList.remove('auto-locked');},330);
  }
  effect('muzzle',muzzle,1.15);
  if(type==='laser'){
    // The independent original red bolt asset is drawn on top of the laser beam.
    const bolt=document.createElement('img');bolt.className='laser-bolt-projectile';
    bolt.src=asset('laser-bolt');bolt.alt='';bolt.draggable=false;
    const span=travelPx;
    bolt.style.width=span+'px';bolt.style.height=tile*1.1+'px';
    bolt.style.left=nozzleX+'px';
    bolt.style.top=(nozzleY-tile*.55)+'px';
    bolt.style.transformOrigin='0 50%';
    bolt.style.transform=`rotate(${fireAngle}deg)`;
    board.append(bolt);setTimeout(()=>bolt.remove(),225);
    effect('beam',origin,1);
    const beam=board.lastChild;
    const distance=travelPx;
    beam.style.left=nozzleX+'px';
    beam.style.width=distance+'px';
    const beamHeight=Math.max(4,tile*.095);
    beam.style.top=(nozzleY-beamHeight/2)+'px';
    beam.style.height=beamHeight+'px';
    beam.style.transformOrigin='0 50%';
    beam.style.transform=`rotate(${fireAngle}deg)`;
    sound(680,.13,'sawtooth');
    if(victim)hit(victim,1);
    else if(wheel)damageWheel(wheel,LASER_DAMAGE);
    else if(shot.barrier)damageBarrier(shot.barrier,LASER_DAMAGE,impact);
    else effect('spark',impact,1.2);
  }else{
    sound(320,.18,'sawtooth');
    const rocket=document.createElement('span');rocket.className='rocket-projectile';
    rocket.innerHTML=`<img src="${asset('rosie-projectile')}" alt="" draggable="false">`;
    const size=tile*2.25,angle=fireAngle,ms=Math.min(900,Math.max(180,travelTiles*92));
    rocket.style.width=size+'px';rocket.style.height=size*.78+'px';
    rocket.style.left=nozzleX+'px';rocket.style.top=nozzleY+'px';
    rocket.style.transform=`translate(-50%,-50%) rotate(${angle}deg)`;
    board.append(rocket);
    requestAnimationFrame(()=>{
      rocket.style.transition=`left ${ms}ms linear,top ${ms}ms linear`;
      rocket.style.left=((impact.x+.5)*tile)+'px';
      rocket.style.top=((impact.y+.5)*tile)+'px';
    });
    const firedSession=sessionId;
    setTimeout(()=>{
      rocket.remove();if(phase!=='playing'||firedSession!==sessionId)return;
      effect('explosion',impact,3.7);effect('spark',impact,2);
      const targets=entities.filter(e=>!e.killed&&e.health>0&&dist(e,impact)<=1);
      targets.forEach(e=>hit(e,2));
      if(wheel)damageWheel(wheel,MISSILE_DAMAGE);
      // A missile deals 2 to a spike barrier: one missile destroys it.
      const struckBarrier=shot.barrier||barrierAt(impact.x,impact.y);
      if(struckBarrier)damageBarrier(struckBarrier,MISSILE_DAMAGE,impact);
      if(!targets.length&&!struckBarrier)popup('BOOM!',impact);
      sound(130,.21,'sawtooth');
    },ms+45);
  }
  updateAimPreview();
 }
 function hit(e,power){
  if(e.killed)return;
  e.health=Math.max(0,e.health-power);
  e.el.classList.add('hurt');setTimeout(()=>e.el?.classList.remove('hurt'),260);
  effect('spark',e,2.2);sound(360,.09,'square');
  if(e.health<=0){
    e.killed=true;deadCount++;score+=e.points;
    // Actual standalone defeat art - Jett's failing jetpack, Chip's stunned UFO, Kitty's smoke-filled retreat.
    setSprite(e,e.id==='jett'?'jett-retreat':e.id==='kitty'?'kitty-retreat':'chip-stun');
    e.el.classList.add('defeated','defeat-'+e.id);
    effect('explosion',e,e.id==='kitty'?2.4:1.85);
    setTimeout(()=>e.el?.remove(),1450);
    popup(`+${e.points} ${e.name.split(' ')[0]} DOWN`,e);
    say(`${e.name} defeated! ${3-deadCount} Fiends remain.`);
  }else{
    setSprite(e,e.id==='chip'?'chip-stun':e.id+'-attack');
    const hurtId=sessionId;setTimeout(()=>{if(hurtId===sessionId&&!e.killed)setSprite(e,e.id);},460);
    popup(`${e.name.split(' ')[0]} ♥${e.health}`,e);
    say(`${e.name} - ${e.health} HP left.`);
  }
  if(got>=target&&deadCount===3){$('cosmic-exit').classList.remove('locked');$('cosmic-exit').classList.add('open');say(level<LEVELS.length?`Portal open! Next: ${LEVELS[level].name}.`:'Final portal unlocked - finish the Odyssey!');}
  ui();
 }
 function positionEnemyShot(shot){
 if(!shot.el)return;
 const w=tile*(shot.owner==='chip'?1.42:.92),h=tile*(shot.owner==='chip'?1.05:.50);
 shot.el.style.width=w+'px';shot.el.style.height=h+'px';
 shot.el.style.left=((shot.x+.5)*tile-w/2)+'px';
 shot.el.style.top=((shot.y+.5)*tile-h/2)+'px';
 const angle=shot.dir==='left'?180:shot.dir==='up'?-90:shot.dir==='down'?90:0;
 shot.el.style.transform=`rotate(${angle}deg)`;
}
 function removeEnemyShot(shot){
 shot.el?.remove();
 const i=enemyShots.indexOf(shot);if(i>=0)enemyShots.splice(i,1);
}
 function spawnEnemyShot(e,dir,now){
 if(phase!=='playing'||e.killed)return;
 const id=e.id,el=id==='chip'?document.createElement('img'):document.createElement('span');
 if(id==='chip')el.src=asset('chip-bolt');
 el.className=`enemy-bolt enemy-bolt-${id}`;
 el.setAttribute('aria-hidden','true');
 const shot={owner:id,source:e,dir,x:e.x,y:e.y,el,stepAt:now+145,remaining:id==='kitty'?6:5};
 board.append(el);enemyShots.push(shot);positionEnemyShot(shot);
 setSprite(e,id==='chip'?'chip-fire':id+'-attack');
 e.until=now+490;
 e.nextAttack=now+(id==='chip'?3150:id==='kitty'?3750:4250);
}
 function maybeFiendAttack(e,now){
 if(now<(e.nextAttack||0)||e.killed||dist(e,player)>6)return;
 let dir=null;
 if(e.x===player.x)dir=player.y>e.y?'down':'up';
 else if(e.y===player.y)dir=player.x>e.x?'right':'left';
 if(!dir)return;
 const [dx,dy]=DIRS[dir];let x=e.x,y=e.y;
 for(let n=0;n<dist(e,player);n++){x+=dx;y+=dy;if(!open(x,y))return;}
 spawnEnemyShot(e,dir,now);
}
 function updateEnemyShots(now){
 for(const shot of [...enemyShots]){
  if(now<shot.stepAt)continue;
  shot.stepAt=now+(shot.owner==='kitty'?125:155);
  const [dx,dy]=DIRS[shot.dir],x=shot.x+dx,y=shot.y+dy;
  if(!open(x,y)||shot.remaining<=0){removeEnemyShot(shot);continue;}
  shot.x=x;shot.y=y;shot.remaining--;positionEnemyShot(shot);
  if(player.x===x&&player.y===y){
   if(now<protectedUntil){effect('spark',player,1.5);popup('SHIELDED!',player);}
   else damage(shot.source);
   removeEnemyShot(shot);
  }
 }
}
 function checkPlayerShots(now){
 if(phase!=='playing')return;
 for(const shot of [...enemyShots]){
  if(shot.x!==player.x||shot.y!==player.y)continue;
  if(now<protectedUntil){effect('spark',player,1.3);popup('SHIELDED!',player);}
  else damage(shot.source);
  removeEnemyShot(shot);
 }
}
 function moveFiend(e,now){if(e.killed)return;if(now<(fiendGraceUntil[e.id]||0))return;if(now<e.next)return;let interval=e.speed;if(now<slowUntil)interval*=2.1;if(e.id==='chip'&&Math.floor(now/2600)%2===0)interval*=.62;e.next=now+interval;
  let goal=null;if(e.kind==='chase')goal=player;
  else{let patrol=e.patrol||[];goal=patrol[e.patrolIndex%patrol.length]||player;if(goal.x===e.x&&goal.y===e.y){e.patrolIndex++;goal=patrol[e.patrolIndex%patrol.length]||player;}
   // Patrol enemies occasionally break their loops to defend nearby treats.
   if(dist(e,player)<4&&Math.floor(now/4700)%3===0)goal=player;
  }
  let direction=bfs(e,goal);if(!direction){const n=neighbors(e);if(n.length)direction=n[Math.floor(Math.random()*n.length)].dir;}
  if(direction){
    const changedDirection=e.lastDir&&e.lastDir!==direction;
    e.x+=DIRS[direction][0];e.y+=DIRS[direction][1];e.lastDir=direction;
    e.el.style.setProperty('--step-ms',Math.min(330,Math.max(175,interval*.7))+'ms');
    if(dist(e,player)<3&&Math.floor(now/700)%3===0){
      setSprite(e,e.id==='chip'?'chip-fire':e.id+'-attack');e.until=now+420;
    }else if(now>e.until){
      if(e.id==='chip'){
        const sprite=interval<330?'chip-dash':
          direction==='up'?'chip-ascent':
          direction==='down'?'chip-rear':
          changedDirection?'chip-turn':'chip';
        setSprite(e,sprite);
      }else setSprite(e,e.id);
    }
    position(e);collide();
  }
  maybeFiendAttack(e,now);
 }
 function tick(now){
  loopId=requestAnimationFrame(tick);if(phase!=='playing'||document.hidden)return;lastTick=now;
  // The game is same-origin with its host. Standalone launches remain supported.
  try{(window.RosieCaptainPerf||window.parent.RosieCaptainPerf)?.mark('Cosmic Odyssey',performance.now(),1000/60)}catch{}
  if(pendingStep&&now>pendingUntil)pendingStep=false;
  if(now>=nextMoveAt&&(pendingStep||heldDir||gamepadDir)){
    const dir=pendingStep?wantFacing:(heldDir||gamepadDir);
    if(advance(now,dir))pendingStep=false;
  }
  for(const e of entities)moveFiend(e,now);
  if(boostUntil&&now>=boostUntil)endBoost();
  updateEnemyShots(now);updateAimPreview();
  positionShield(now);
  const opacity=now<protectedUntil&&Math.floor(now/220)%2===0?'0.87':'1';
  if(player.el.style.opacity!==opacity)player.el.style.opacity=opacity;
 }
 // A single continuous requestAnimationFrame loop rather than per-enemy timers.
 function controls(){
  window.RosieGamepad?.subscribe($('cosmic-app'),frame=>{
    const {pressed,move,aim}=frame,api=window.RosieGamepad;
    const step=api.menuStep(frame),confirm=api.confirm(frame),back=api.back(frame);
    const dialog=$('card-detail-modal');
    if(dialog?.open){
      if(back)$('card-detail-close').click();
      else if(pressed.start)$('card-detail-launch').click();
      else if(step)$(step<0?'card-detail-prev':'card-detail-next').click();
      else if(confirm)$('card-detail-display').click();
      return;
    }
    if(phase==='playing'){
      if(pressed.start||pressed.x||back){pause();return;}
      if(move!==gamepadDir){gamepadDir=move;if(move)requestMove(move);}
      if(aim){aimFacing=aim;independentAim=true;position(player);updateAimPreview();}
      if(pressed.rt||pressed.rb)fire('laser');
      if(pressed.lt||pressed.lb)fire('rocket');
      if(pressed.a||pressed.y)activateBoost();
      return;
    }
    gamepadDir=null;
    if(phase==='paused'){
      if(pressed.start)$('pause-play').click();
      else if(pressed.x)$('pause-retry').click();
      else if(back)$('pause-levels').click();
      else api.menu(frame,$('cosmic-pause-menu'));
      return;
    }
    if(phase==='level-clear'||phase==='win'){
      if(step)selectVictoryScene(victorySceneIndex+step);
      else if(confirm||pressed.x)start();
      else if(back){enter('start','Choose a sector to launch.','LAUNCH MISSION');}
      return;
    }
    const select=$('stage-select');
    if(step&&select){select.value=String(Math.max(1,Math.min(LEVELS.length,Number(select.value||1)+step)));syncMissionGrid();return;}
    if(confirm||pressed.x)start();
  },()=>{gamepadDir=null;});
  const dirForKey=k=>({arrowup:'up',arrowright:'right',arrowdown:'down',arrowleft:'left',w:'up',a:'left',s:'down',d:'right'})[k.toLowerCase()];
  document.addEventListener('keydown',e=>{
    const dir=dirForKey(e.key);
    if(dir&&phase!=='playing'){
      if(phase==='start'||phase==='lose'){
        const select=$('stage-select');
        if(select&&document.activeElement!==select){e.preventDefault();const step=dir==='up'||dir==='left'?-1:1;select.value=String(Math.max(1,Math.min(LEVELS.length,Number(select.value||1)+step)));syncMissionGrid();}
      }
      return;
    }
    if(dir){
      e.preventDefault();
      if(e.shiftKey&&e.key.startsWith('Arrow')){
        if(phase==='playing'){
          aimFacing=dir;independentAim=true;position(player);updateAimPreview();
        }
        return;
      }
      const code=e.code||e.key;
      if(e.repeat||pressedKeys.has(code))return;
      pressedKeys.set(code,dir);heldDir=dir;requestMove(dir);return;
    }
    if(phase!=='playing')return;
    if(e.code==='Space'||e.key===' '){e.preventDefault();if(!e.repeat)fire('laser');}
    else if(e.key==='Enter'||e.code==='NumpadEnter'||e.key.toLowerCase()==='x'){e.preventDefault();if(!e.repeat)fire('rocket');}
    else if(e.key.toLowerCase()==='b'){e.preventDefault();if(!e.repeat)activateBoost();}
    else if(e.key==='Escape'||e.key.toLowerCase()==='p'){e.preventDefault();if(!e.repeat)pause();}
  });
  document.addEventListener('keyup',e=>{
    const dir=dirForKey(e.key);if(!dir)return;
    pressedKeys.delete(e.code||e.key);
    heldDir=[...pressedKeys.values()].at(-1)||null;
  });
  window.addEventListener('blur',()=>{heldDir=null;pendingStep=false;pressedKeys.clear();});
  // A touch joystick which sends the same cardinal directions as the D-pad.
  // It does not modify pathfinding, speed, collision, or shooting behavior.
  const modeButton=$('control-mode-toggle');
  const joystick=$('joystick'),knob=$('joystick-knob');
  const dpad=document.querySelector('.dpad');
  let stickPointer=null,stickDirection=null,stickTriggered=false;
  const stepToggle=$('step-mode-toggle'),aimStick=$('aim-joystick'),aimKnob=$('aim-joystick-knob');
  const setStepMode=next=>{oneStepStick=!!next;if(stepToggle){stepToggle.setAttribute('aria-pressed',String(oneStepStick));stepToggle.title=oneStepStick?'Continuous joystick steering':'One square per drag';}try{localStorage.setItem('cosmicStickOneStep',oneStepStick?'1':'0')}catch{}};
  if(stepToggle){stepToggle.addEventListener('click',()=>setStepMode(!oneStepStick));try{setStepMode(localStorage.getItem('cosmicStickOneStep')==='1')}catch{setStepMode(false)}}
  let aimPointer=null;
  function resetStick(){
    stickPointer=null;stickTriggered=false;
    if(heldDir===stickDirection)heldDir=null;
    stickDirection=null;
    if(knob)knob.style.transform='translate(-50%, -50%)';
  }
  function switchControls(mode){
    const stick=mode==='joystick';
    resetStick();
    heldDir=null;
    if(dpad)dpad.hidden=stick;
    if(joystick)joystick.hidden=!stick;
    if(modeButton){
      modeButton.textContent=stick?'D-PAD':'JOYSTICK';
      modeButton.setAttribute('aria-pressed',String(stick));
      modeButton.setAttribute('aria-label',stick?'Switch to D-pad steering':'Switch to joystick steering');
      modeButton.title=stick?'Return to D-pad steering':'Try joystick steering';
    }
    try{localStorage.setItem('cosmicSteeringMode',stick?'joystick':'dpad');}catch(_){}
  }
  function updateStick(ev){
    if(stickPointer!==ev.pointerId||!joystick)return;
    const r=joystick.getBoundingClientRect();
    const dx=ev.clientX-(r.left+r.width/2),dy=ev.clientY-(r.top+r.height/2);
    const radius=Math.min(r.width,r.height)*.29;
    const dist=Math.hypot(dx,dy);
    const fraction=dist?Math.min(1,radius/dist):0;
    const x=dx*fraction,y=dy*fraction;
    if(knob)knob.style.transform='translate(calc(-50% + '+x+'px), calc(-50% + '+y+'px))';
    const next=dist<9?null:(Math.abs(dx)>=Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'));
    if(next!==stickDirection){
      if(heldDir===stickDirection)heldDir=null;
      stickDirection=next;
      if(next){
        if(oneStepStick){if(!stickTriggered){stickTriggered=true;requestMove(next);}}
        else{heldDir=next;requestMove(next);}
      }
    }
  }
  if(modeButton){
    modeButton.addEventListener('click',()=>switchControls(joystick?.hidden?'joystick':'dpad'));
  }
  if(joystick){
    joystick.addEventListener('pointerdown',ev=>{
      if(stickPointer!==null)return;
      ev.preventDefault();
      stickPointer=ev.pointerId;stickTriggered=false;
      joystick.setPointerCapture?.(ev.pointerId);
      updateStick(ev);
    });
    joystick.addEventListener('pointermove',ev=>{
      if(stickPointer===ev.pointerId){ev.preventDefault();updateStick(ev);}
    });
    const release=ev=>{if(stickPointer===ev.pointerId)resetStick();};
    joystick.addEventListener('pointerup',release);
    joystick.addEventListener('pointercancel',release);
    joystick.addEventListener('lostpointercapture',release);
    window.addEventListener('blur',resetStick);
  }
  // Right stick changes the firing orientation without entering the movement controller.
  if(aimStick){
    const moveAim=ev=>{
      if(aimPointer!==ev.pointerId)return;
      const r=aimStick.getBoundingClientRect(),dx=ev.clientX-(r.left+r.width/2),dy=ev.clientY-(r.top+r.height/2);
      const distance=Math.hypot(dx,dy),radius=Math.min(r.width,r.height)*.29,scale=distance?Math.min(1,radius/distance):0;
      if(aimKnob)aimKnob.style.transform=`translate(calc(-50% + ${dx*scale}px),calc(-50% + ${dy*scale}px))`;
      if(distance>=9){aimFacing=Math.abs(dx)>=Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');independentAim=true;position(player);updateAimPreview();}
    };
    const releaseAim=ev=>{if(aimPointer!==ev.pointerId)return;aimPointer=null;if(aimKnob)aimKnob.style.transform='translate(-50%,-50%)'};
    aimStick.addEventListener('pointerdown',ev=>{if(aimPointer!==null)return;ev.preventDefault();aimPointer=ev.pointerId;aimStick.setPointerCapture?.(ev.pointerId);moveAim(ev)});
    aimStick.addEventListener('pointermove',ev=>{if(aimPointer===ev.pointerId){ev.preventDefault();moveAim(ev)}});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])aimStick.addEventListener(name,releaseAim);
    window.addEventListener('blur',()=>{aimPointer=null;if(aimKnob)aimKnob.style.transform='translate(-50%,-50%)'});
  }
  let savedMode='joystick';
  try{savedMode=localStorage.getItem('cosmicSteeringMode')||'joystick';}catch(_){}
  switchControls(savedMode==='joystick'?'joystick':'dpad');
  document.querySelectorAll('.dpad button').forEach(btn=>{
    const dir=btn.dataset.dir;
    btn.addEventListener('pointerdown',ev=>{
      ev.preventDefault();btn.setPointerCapture?.(ev.pointerId);
      heldDir=dir;requestMove(dir);
    });
    const stop=()=>{if(heldDir===dir)heldDir=null;};
    btn.addEventListener('pointerup',stop);
    btn.addEventListener('pointercancel',stop);
    btn.addEventListener('lostpointercapture',stop);
    btn.addEventListener('click',ev=>{if(ev.detail===0)requestMove(dir);});
  });
  board.addEventListener('touchstart',e=>{if(e.touches.length===1)touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
  board.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
  board.addEventListener('touchend',e=>{
    if(!touchStart||!e.changedTouches[0])return;
    const dx=e.changedTouches[0].clientX-touchStart.x,dy=e.changedTouches[0].clientY-touchStart.y;touchStart=null;
    if(Math.max(Math.abs(dx),Math.abs(dy))<9)return;
    requestMove(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');
  },{passive:true});
  $('scene-toggle').addEventListener('click',()=>{
    const index=SCENES.findIndex(o=>o.id===scene);
    changeScene(SCENES[(index+1)%SCENES.length].id);
  });
  const stageSelect=$('stage-select');if(stageSelect){
    stageSelect.innerHTML=LEVELS.map((s,i)=>`<option value="${i+1}">${i+1}. ${s.name}</option>`).join('');
    stageSelect.value='1';
    const missionGrid=$('mission-grid');
    if(missionGrid){
      missionGrid.innerHTML=LEVELS.map((s,i)=>`<button type="button" data-level="${i+1}" aria-label="Mission ${i+1}: ${s.name}"><b>${i+1}</b><span>${s.name}</span></button>`).join('');
      missionGrid.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{stageSelect.value=b.dataset.level;syncMissionGrid();}));
      stageSelect.addEventListener('change',syncMissionGrid);
      syncMissionGrid();
    }
  }
  $('laser').addEventListener('click',()=>fire('laser'));
  $('rocket').addEventListener('click',()=>fire('rocket'));
  $('boost').addEventListener('click',activateBoost);
  // Move the original controls, keeping a single set of event handlers and IDs.
  const desktopConsole=matchMedia('(min-width:1100px) and (min-height:650px) and (orientation:landscape) and (hover:hover) and (pointer:fine)');
  const phoneConsole=matchMedia('(max-width:759px) and (orientation:portrait)');
  function placeMissionActions(){
   const header=document.querySelector('.cosmic-banner-top');
   const destination=desktopConsole.matches?$('desktop-mission-actions'):header;
   destination.append($('pause-top'),$('retry-top'));
   const modeDestination=phoneConsole.matches?header:document.querySelector('.status-line');
   modeDestination.append($('control-mode-toggle'),$('step-mode-toggle'));
  }
  placeMissionActions();
  desktopConsole.addEventListener('change',placeMissionActions);
  phoneConsole.addEventListener('change',placeMissionActions);
  $('pause-top').addEventListener('click',pause);
  $('retry-top').addEventListener('click',()=>{
    if(!window.confirm('Retry this sector from the beginning?'))return;
    const select=$('stage-select');if(select)select.value=String(level);
    phase='start';start();
  });
  $('pause-play').addEventListener('click',start);
  $('pause-retry').addEventListener('click',()=>{
    $('stage-select').value=String(level);
    phase='start';start();
  });
  $('pause-levels').addEventListener('click',()=>{
    $('stage-select').value=String(level);
    enter('start','Choose a sector to launch.','LAUNCH MISSION');
    veil.classList.add('selecting-sector');
    $('stage-select').focus({preventScroll:true});
  });
  $('start').addEventListener('click',start);
  $('victory-continue').addEventListener('click',start);
  $('victory-prev').addEventListener('click',()=>selectVictoryScene(victorySceneIndex-1));
  $('victory-next').addEventListener('click',()=>selectVictoryScene(victorySceneIndex+1));
  document.addEventListener('keydown',e=>{
   if(!victoryOverlay||victoryOverlay.hidden)return;
   if(e.key==='ArrowLeft'){e.preventDefault();selectVictoryScene(victorySceneIndex-1);}
   else if(e.key==='ArrowRight'){e.preventDefault();selectVictoryScene(victorySceneIndex+1);}
  });
  window.addEventListener('resize',()=>{const next=desiredMazeLayout();if(phase==='start'&&(cols!==next.cols||rows!==next.rows))init(false);else resize();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='playing')pause();});
 }
 controls();init();enter('start','Explore ten distinct cosmic environments. Collect biscuits to power lasers (1 treat) and rockets (2 treats), defeat three Fiends, and reach the portal. Choose any stage below to playtest it directly.','LAUNCH MISSION');loopId=requestAnimationFrame(tick);
})();

// Space is a game key even while the launch screen is visible.
document.addEventListener('keydown',event=>{
 if((event.code==='Space'||event.key===' ')&&!event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))event.preventDefault();
},true);
