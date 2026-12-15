// Applies reviewed Captain and Secret Santa changes to the SHA-verified production source. Preview only.
import{readFile as R,writeFile as W,mkdir as M,mkdtemp as D}from'node:fs/promises';import{createHash as H}from'node:crypto';import{spawnSync as S}from'node:child_process';import{dirname as P}from'node:path';const allowed='preview';if(process.env.VERCEL_ENV!==allowed)throw Error('Incorrect Vercel deployment environment');
const hash=b=>H('sha1').update(b).digest('hex');if(hash(await R('package.json'))!=='8a30e008b5d4048efaed135aab6dbfb411decb1f'||hash(await R('src/main.jsx'))!=='79f5f5b161d226833cf0edc9d847a49a445c9b3f')throw Error('Not the exact live Rosie source');
const B='a64455cd416db5e8a118438f4b481468b339ab34',N='4275dd0dd734f65819312cafa9019a1daa905a20',root='https://raw.githubusercontent.com/Sizzle505/Rosie-App/';
const get=async(ref,p)=>{const r=await fetch(root+ref+'/'+p);if(!r.ok)throw Error(ref+' '+p+' '+r.status);return Buffer.from(await r.arrayBuffer())};
const work=await D('/tmp/rosie-reconcile-');
const SANTA="4c18bdd20994fea027d83daf9ac9c543f397ea71";const santa=[["modified","api/_lib/secretSantaMail.js"],["modified","api/_lib/secretSantaNotifications.js"],["modified","api/secret-santa.js"],["added","docs/Secret-Santa-Boutique-Rollout.md"],["added","src/RosieGiftBoutique.css"],["added","src/RosieGiftBoutique.jsx"],["modified","src/RosieSecretSanta.jsx"],["added","src/rosieGiftCatalog.js"],["modified","tests/secret-santa-api.test.mjs"],["added","tests/secret-santa-boutique.test.mjs"]];const santaPaths=new Set(santa.map(x=>x[1]));
const conflicts=[];let kept=0,merged=0;for(const [kind,p]of [["modified","index.html"],["added","public/briefings/briefing.js"],["added","public/briefings/cosmic-desktop.webp"],["added","public/briefings/cosmic-iphone.webp"],["added","public/briefings/kuroi-desktop.webp"],["added","public/briefings/kuroi-iphone.webp"],["added","public/briefings/tunnel-desktop.webp"],["added","public/briefings/tunnel-iphone.webp"],["added","public/briefings/yacht-desktop.webp"],["added","public/briefings/yacht-iphone.webp"],["added","public/captain-perf.js"],["modified","public/cosmic-odyssey/game.js"],["modified","public/cosmic-odyssey/index.html"],["modified","src/CaptainCinematicEnvironment.jsx"],["modified","src/EmberTunnelDrill.jsx"],["modified","src/KuroiFireworksCanvas.jsx"],["modified","src/captain-arcade-backgrounds.css"],["modified","src/captain-control-surfaces.css"],["modified","src/captain-immersive.css"],["added","src/captainFrameLoop.js"],["modified","src/emberAugerFX.js"],["modified","src/emberDrillPainter.js"],["modified","src/emberNewBackgrounds.js"],["modified","src/emberTunnelRibbons.js"],["modified","src/emberTunnelSculpture.js"],["modified","src/main.jsx"],["modified","src/yachtArenaBoss.js"],["modified","src/yachtDashExpansion.css"],["modified","src/yachtDashExpansion.js"],["modified","src/yachtDashExpansion.test.js"],["added","tests/yacht-art-preload.test.mjs"],["modified","tests/yacht-dash.test.mjs"],["modified","tests/yacht-kuroi-arena-touch-input.test.mjs"],["modified","tests/yacht-kuroi-finale.test.mjs"],...santa]){const dest=await R(p).catch(e=>{if(e.code==='ENOENT')return null;throw e});
const next=await get(santaPaths.has(p)?SANTA:N,p);if(dest?.equals(next))continue;if(kind==='added'){if(dest){if(p.endsWith('.webp')){kept++;continue;}conflicts.push(p);continue;}await M(P(p),{recursive:true});await W(p,next);continue;}if(!dest){conflicts.push(p);continue;}const before=await get(B,p);if(dest.equals(before)){await W(p,next);continue;}
// The sole conflict is an append-only Captain rule; preserve all live CSS.
if(p==='src/captain-control-surfaces.css'&&next.subarray(0,before.length).equals(before)){
 const suffix=next.subarray(before.length);const marker='Keep inactive Captain cabinets mounted';
 if(suffix.includes(Buffer.from(marker))&&!dest.includes(Buffer.from(marker))){await W(p,Buffer.concat([dest,Buffer.from('\n'),suffix]));merged++;continue;}
}await Promise.all([W(work+'/base',before),W(work+'/live',dest),W(work+'/candidate',next)]);
const result=S('git',['merge-file','-p',work+'/live',work+'/base',work+'/candidate'],{maxBuffer:4e6});if(result.status!==0){conflicts.push(p);continue;}if(result.stdout.includes(Buffer.from('<<<<<<< ')))throw Error('Unmerged output '+p);await W(p,result.stdout);merged++;}console.log('ROSIE_RECONCILE',JSON.stringify({conflicts,kept,merged}));if(conflicts.length)throw Error('Captain or Santa files need manual reconciliation; no deployable artifact');

/* Prevent the poem fitting pass from observing the text it changes. The
   fixed scroll footprint, window resize and font events remain observed. */
const garden="src/RosieHaikuGarden.jsx";
let g=await R(garden,"utf8");
if(hash(Buffer.from(g))!=="44274952438dcf2b05a85c432971d7fbc9bcb7e2")throw Error("Unexpected Haiku Garden source");
const from='      observer?.observe(verse);\n      const meta = scroll.querySelector(".haiku-scroll-meta");\n      if (meta) observer?.observe(meta);\n';
if(!g.includes(from))throw Error("Haiku observer anchor missing");
g=g.replace(from,"      // Observe the scroll footprint, not the font-sized text being fitted.\n");
const oldObserver='    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;';
if(!g.includes(oldObserver))throw Error("Haiku observer constructor missing");
g=g.replace(oldObserver,`    let lastWidth = -1, lastHeight = -1;
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(entries => {
      const rect = entries[0]?.contentRect;
      if (!rect || (rect.width === lastWidth && rect.height === lastHeight)) return;
      lastWidth = rect.width; lastHeight = rect.height;
      fit();
    }) : null;`);
await W(garden,g);
console.log("ROSIE_HAIKU_LAYOUT observer feedback removed");
// Local tests only: no real Secret Santa invitations are dispatched.
const tests=S(process.execPath,["--test","tests/secret-santa-api.test.mjs","tests/secret-santa-boutique.test.mjs","tests/rosie-ai.test.mjs"],{stdio:"inherit",env:{PATH:process.env.PATH||"",HOME:process.env.HOME||"/tmp",NODE_ENV:"test"}});
if(tests.status!==0)throw Error("Integrated API/feature tests failed");
if(process.env.VENICE_API_KEY){
  const {generateRosieAnswer}=await import(process.cwd()+"/api/_lib/rosieGeneration.js");
  for(const [topic,mood,pet] of [["a rainy garden","zen","rosie"],["a birthday cake","sweet","teddy"]]){
    const t=Date.now();
    try{
      const answer=await generateRosieAnswer({feature:"haiku",input:{topic,mood,variation:0},key:process.env.VENICE_API_KEY,pet});
      console.log("ROSIE_HAIKU_LIVE_SMOKE",JSON.stringify({pet,metre:answer.metre,counts:answer.counts,ms:Date.now()-t}));
    }catch(e){console.log("ROSIE_HAIKU_LIVE_SMOKE",JSON.stringify({pet,error:e.code||"unknown",ms:Date.now()-t}));}
  }
}else console.log("ROSIE_HAIKU_LIVE_SMOKE preview key not configured");
