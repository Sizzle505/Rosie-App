import { chromium, webkit, devices } from 'playwright';
import { mkdir, writeFile, appendFile, readFile } from 'node:fs/promises';
const mobile=['iphone','portrait-chromium'].includes(process.env.QA_DEVICE);
const portraitChromium=process.env.QA_DEVICE==='portrait-chromium';
const headed=process.env.QA_HEADED==='1';
const browser=await (mobile&&!portraitChromium?webkit:chromium).launch({headless:!headed});
const webkitLabel=headed?'iPhone-sized WebKit (headed Linux)':'iPhone-sized WebKit';
const options=mobile?{...devices['iPhone 13'],deviceScaleFactor:3}:{viewport:{width:1440,height:900},deviceScaleFactor:1};
const targets={production:process.env.QA_PRODUCTION||'https://rosieverse.app',candidate:process.env.QA_CANDIDATE||'http://127.0.0.1:4173'};
const results=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function clickIf(loc){if(await loc.isVisible().catch(()=>false))await loc.click({timeout:5000});}
async function sample(frame,game,ms=8500,transformHook=true){
  return frame.evaluate(({game,ms,transformHook})=>new Promise(resolve=>{
    const times=[],updates=[];let last=null,frameId=0,stopped=false,activeMs=0,endedPhase=null;
    // Build an active-state cache once per frame, not on the painter's hot path.
    const suite=game==='tunnel'?document.querySelector('.ember-suite'):null;
    let tunnelActive=Boolean(suite?.querySelector('button[aria-label="Pause run"]:not(:disabled)'));
    const isActive=()=>{
      if(game==='tunnel')return tunnelActive;
      return game!=='cosmic'||document.querySelector('#veil')?.classList.contains('hidden')&& !['lose','win','level-clear','paused'].includes(document.querySelector('#veil')?.dataset.phase);
    };
    const selector=game==='yacht'?'.sea-pickup':game==='kuroi'?'.yacht-arena-actor':game==='cosmic'?'#board .sprite':null;
    let observer,oldTransform,ctx;
    if(selector){
      observer=new MutationObserver(records=>{
        if(isActive()&&records.some(r=>r.target.matches?.(selector)||[...r.addedNodes].some(n=>n.matches?.(selector))))updates.push(performance.now());
      });
      observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['style'],childList:true});
    }else if(transformHook){
      const canvas=suite?.querySelector('canvas');
      ctx=canvas?.getContext('2d');
      if(ctx){oldTransform=ctx.setTransform;ctx.setTransform=function(...args){if(tunnelActive)updates.push(performance.now());return oldTransform.apply(this,args)};}
    }
    const start=performance.now();
    function loop(t){if(stopped)return;if(suite)tunnelActive=Boolean(suite.querySelector('button[aria-label="Pause run"]:not(:disabled)'));if(isActive()){if(last!==null){times.push(t-last);activeMs+=t-last;}last=t;}else{last=null;endedPhase=game==='tunnel'?(window.__captainTunnelSteerProbe?.result||'tunnel-not-running'):document.querySelector('#veil')?.dataset.phase;}frameId=requestAnimationFrame(loop);}
    frameId=requestAnimationFrame(loop);
    setTimeout(()=>{
      stopped=true;cancelAnimationFrame(frameId);observer?.disconnect();if(ctx&&oldTransform)ctx.setTransform=oldTransform;
      const total=times.reduce((a,b)=>a+b,0);
      const sorted=[...times].sort((a,b)=>b-a),slow=sorted.slice(0,Math.max(1,Math.ceil(sorted.length*.01)));
      const unique=updates.filter((t,i)=>i===0||t-updates[i-1]>2);
      const round=n=>Number.isFinite(n)?Math.round(n*100)/100:null;
      resolve({samples:times.length,fps:round(1000*times.length/total),
        low1:round(1000*slow.length/slow.reduce((a,b)=>a+b,0)),p95Ms:round(sorted[Math.floor(sorted.length*.05)]),
        framesOver25ms:times.filter(x=>x>25).length,framesOver50ms:times.filter(x=>x>50).length,
        observedMotionHz:game==='tunnel'&&!transformHook?null:round(unique.length/activeMs*1000),
        activeMs:round(activeMs),endedPhase,durationMs:round(performance.now()-start),visible:!document.hidden});
    },ms);
  }),{game,ms,transformHook});
}

// Separate diagnostic passes so tracing overhead never changes the release benchmark.
async function writeTunnelTrace(cdp, filename){
  let timer;
  const completed=new Promise((resolve,reject)=>{
    cdp.once('Tracing.tracingComplete',resolve);
    timer=setTimeout(()=>reject(Error('Chromium trace completion timed out')),15000);
  });
  try{
    await cdp.send('Tracing.end');
    const {stream,dataLossOccurred}=await completed;
    if(!stream)throw Error('Chromium did not return a trace stream');
    const path='artifacts/captain-perf/'+filename+'.json';
    try{
      for(;;){
        const chunk=await cdp.send('IO.read',{handle:stream,size:524288});
        if(chunk.data)await appendFile(path,chunk.base64Encoded?Buffer.from(chunk.data,'base64'):chunk.data);
        if(chunk.eof)break;
      }
    }finally{await cdp.send('IO.close',{handle:stream}).catch(()=>{});}
    const events=JSON.parse(await readFile(path,'utf8')).traceEvents;
    const totals=new Map(), frames={};
    for(const e of events){
      if(['DrawFrame','DroppedFrame','BeginFrame','SubmitCompositorFrame'].includes(e.name))frames[e.name]=(frames[e.name]||0)+1;
      if(e.ph!=='X'||!e.dur||!(/Raster|Composite|Layout|Paint|AnimationFrame|RunTask|Gpu|DrawFrame|Commit/i.test(e.name)))continue;
      const entry=totals.get(e.name)||{count:0,ms:0,maxMs:0};
      entry.count++;entry.ms+=e.dur/1000;entry.maxMs=Math.max(entry.maxMs,e.dur/1000);totals.set(e.name,entry);
    }
    const top=[...totals].sort((a,b)=>b[1].ms-a[1].ms).slice(0,18).map(([name,e])=>[name,e.count,Math.round(e.ms),Math.round(e.maxMs)]);
    return {path,dataLossOccurred,eventCount:events.length,frameEvents:frames,topEventDurations:top};
  }finally{clearTimeout(timer);}
}
async function isolateTunnelPaint(page){
  return page.evaluate(()=>{
    const canvas=document.querySelector('.ember-canvas');
    const suite=canvas?.closest('.ember-suite');
    if(!suite)throw Error('Tunnel suite not found for visual isolation');
    let hidden=0;
    for(let kept=suite;kept?.parentElement;kept=kept.parentElement){
      for(const sibling of kept.parentElement.children){
        if(sibling===kept||!(sibling instanceof HTMLElement)||['SCRIPT','STYLE','LINK'].includes(sibling.tagName))continue;
        sibling.style.setProperty('content-visibility','hidden','important');
        for(const media of sibling.querySelectorAll('video,audio'))media.pause();
        hidden++;
      }
      if(kept===document.body)break;
    }
    return hidden;
  });
}

async function applyTunnelProbe(page,mode){
  return page.evaluate(mode=>{
    const canvas=document.querySelector('.ember-canvas');
    const ctx=canvas?.getContext('2d');
    if(!canvas||!ctx)throw Error('Tunnel canvas unavailable for diagnostic');
    const starting=[canvas.width,canvas.height];
    const before=canvas.getBoundingClientRect();
    if(mode.endsWith('-direct-stamps')){
      // Disable only the terrain stamp selection. Keep the actual canvas
      // class, layout, and all other rendering and simulation unchanged.
      const classes=canvas.classList;
      const contains=classes.contains.bind(classes);
      classes.contains=(name)=>name==='ember-canvas'?false:contains(name);
    }
    if(mode.startsWith('fixed-raster-')||mode.startsWith('mural-')){
      // Test the painter at normal-quality backing. Prevent the adaptive
      // scaler from changing the test's pixel workload mid-sample.
      const area=Math.max(1,before.width*before.height);
      const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(1250000/area));
      const scale=mode.startsWith('mural-')?.55:1;
      const pinned=[Math.round(before.width*dpr*scale),Math.round(before.height*dpr*scale)];
      for(const [axis,index] of [['width',0],['height',1]]){
        const prop=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,axis);
        prop.set.call(canvas,Math.max(1,pinned[index]));
        Object.defineProperty(canvas,axis,{configurable:true,get(){return prop.get.call(this);},set(){}});
      }
      const after=canvas.getBoundingClientRect();
      if(Math.abs(before.width-after.width)>1||Math.abs(before.height-after.height)>1)
        throw Error('Pinned backing changed visible layout');
      const omitted={
        'fixed-raster-no-images':['drawImage'],
        'fixed-raster-no-shapes':['fill','stroke','fillRect','strokeRect','fillText','strokeText'],
        'fixed-raster-no-clips':['clip'],
        'fixed-raster-no-draw':['drawImage','fill','stroke','clip','fillRect','strokeRect','clearRect','fillText','strokeText','putImageData']
      };
      for(const name of omitted[mode]||[])if(typeof ctx[name]==='function')ctx[name]=()=>{};
    }else if(mode==='reduced-backing'){
      canvas.width=Math.max(1,Math.round(canvas.width*.55));
      canvas.height=Math.max(1,Math.round(canvas.height*.55));
      const after=canvas.getBoundingClientRect();
      if(Math.abs(before.width-after.width)>1||Math.abs(before.height-after.height)>1)
        throw Error('Changing backing size unexpectedly changed CSS layout');
    }else if(mode==='no-draw'||mode==='active-isolated-no-draw'){
      // Diagnostic-only: leave game state and input alive, but suppress 2D
      // submissions and clipping in this one fresh browser context.
      for(const name of ['drawImage','fill','stroke','clip','fillRect','strokeRect','clearRect','fillText','strokeText','putImageData'])
        if(typeof ctx[name]==='function')ctx[name]=()=>{};
    }
    return {starting,backing:[canvas.width,canvas.height],css:[before.width,before.height]};
  },mode);
}
async function goToCaptain(page,base){
  for(let attempt=0;;attempt++){
    try{return await page.goto(base+'/#captain',{waitUntil:'domcontentloaded',timeout:60000});}
    catch(error){
      if(attempt>=1||!/TLS handshake|Connection reset|ERR_CONNECTION_RESET|ERR_NETWORK_CHANGED/i.test(String(error)))throw error;
      await sleep(1200);
    }
  }
}

async function referenceCadence(browser,base){
  const context=await browser.newContext(options);
  const page=await context.newPage();
  const cadence=(kind)=>page.evaluate(kind=>new Promise(resolve=>{
    const canvas=kind==='canvas'?document.querySelector('canvas'):null;
    const ctx=canvas?.getContext('2d');
    let first,last,count=0,raf=0,peak=0;
    const started=performance.now();
    const step=t=>{
      if(first===undefined)first=t;
      if(last!==undefined){count++;peak=Math.max(peak,t-last);}
      last=t;
      if(ctx){
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle='#a982f0';
        ctx.fillRect((count*7)%300,60,72,72);
      }
      raf=requestAnimationFrame(step);
    };
    raf=requestAnimationFrame(step);
    setTimeout(()=>{
      cancelAnimationFrame(raf);
      const elapsed=last-first;
      resolve({kind,frames:count,fps:elapsed>0?+(1000*count/elapsed).toFixed(2):null,peakMs:+peak.toFixed(2),wallMs:Math.round(performance.now()-started),visible:!document.hidden});
    },3500);
  }),kind);
  try{
    const blank=await cadence('blank');
    await page.setContent('<canvas width="752" height="828" style="width:376px;height:414px"></canvas>');
    const canvas=await cadence('canvas');
    console.log('CAPTAIN_REFERENCE '+JSON.stringify({device:portraitChromium?'Portrait Chromium':mobile?webkitLabel:'Desktop Chromium',blank,canvas}));
    await goToCaptain(page,base);
    await page.locator('.ember-suite').waitFor({state:'visible',timeout:25000});
    await page.locator('.loading-screen').waitFor({state:'hidden',timeout:20000}).catch(()=>{});
    const idle=await cadence('captain-idle');
    console.log('CAPTAIN_REFERENCE '+JSON.stringify({device:portraitChromium?'Portrait Chromium':mobile?webkitLabel:'Desktop Chromium',idle}));
    // Separate fresh-page probes: distinguish inactive iframe execution from
    // CSS animation/painting and from the rest of the mounted application.
    const layerProbes={
      'idle-no-filter':['filter','none'],
      'idle-no-backdrop-filter':['backdrop-filter','none'],
      'idle-no-mask':['mask-image','none'],
      'idle-no-fixed-background':['background-attachment','scroll']
    };
    for(const probe of ['idle-no-cosmic','idle-no-css-motion','idle-no-outer-atmosphere','idle-no-yacht-atmosphere','idle-no-other-cabinets','idle-paint-isolated',...Object.keys(layerProbes)]){
      await page.goto('about:blank');
      await goToCaptain(page,base);
      await page.locator('.ember-suite').waitFor({state:'visible',timeout:25000});
      await page.locator('.loading-screen').waitFor({state:'hidden',timeout:20000}).catch(()=>{});
      const layer=layerProbes[probe];
      const before=layer?await cadence(probe+'-before'):null;
      const changed=layer?await page.evaluate(([property,replacement])=>{
        const samples=[];
        let count=0;
        for(const node of document.querySelectorAll('body,body *')){
          const rect=node.getBoundingClientRect();
          if(rect.width===0||rect.height===0||rect.bottom<=0||rect.right<=0||rect.top>=innerHeight||rect.left>=innerWidth)continue;
          for(const pseudo of ['', '::before', '::after']){
            const style=getComputedStyle(node,pseudo||null);
            if(style.display==='none'||style.visibility==='hidden'||(pseudo&&['none','normal'].includes(style.content)))continue;
            const value=style.getPropertyValue(property);
            if(property==='background-attachment'?!value.includes('fixed'):(!value||value==='none'))continue;
            count++;
            if(samples.length<12)samples.push({tag:node.tagName,classes:(node.getAttribute('class')||'').slice(0,160),pseudo,value:value.slice(0,140)});
          }
        }
        const style=document.createElement('style');
        const prefix=property==='backdrop-filter'||property==='mask-image'?'-webkit-'+property+':'+replacement+'!important;':'';
        style.textContent='*,*::before,*::after{'+prefix+property+':'+replacement+'!important}';
        document.head.append(style);
        return {count,samples};
      },layer):probe==='idle-paint-isolated'?await isolateTunnelPaint(page):await page.evaluate(probe=>{
        if(probe==='idle-no-cosmic'){
          const frames=[...document.querySelectorAll('iframe[title*="Cosmic Odyssey"]')];
          for(const frame of frames)frame.src='about:blank';
          return frames.length;
        }
        const paintGroups={
          'idle-no-outer-atmosphere':'.captain-outer-scene',
          'idle-no-yacht-atmosphere':'.captain-cinematic,.captain-level-effects',
          'idle-no-other-cabinets':'.captain-fullscreen-frame:not(:has(.ember-suite))'
        };
        const selector=paintGroups[probe];
        if(selector){
          const nodes=[...document.querySelectorAll(selector)];
          for(const node of nodes){
            node.style.setProperty('content-visibility','hidden','important');
            for(const video of node.querySelectorAll('video'))video.pause();
          }
          return nodes.map(node=>({tag:node.tagName,classes:node.getAttribute('class'),label:node.getAttribute('aria-label')}));
        }
        const style=document.createElement('style');
        style.textContent='*,*::before,*::after{animation-play-state:paused!important;transition:none!important}';
        document.head.append(style);
        return 1;
      },probe);
      await sleep(1000);
      const result=await cadence(probe);
      console.log('CAPTAIN_REFERENCE '+JSON.stringify({device:portraitChromium?'Portrait Chromium':mobile?webkitLabel:'Desktop Chromium',probe,changed,result,...(before?{before}:{})}));
      // Hash navigation alone does not restore modified DOM.
      await page.goto('about:blank');
    }
  }finally{await context.close();}
}
async function checkTunnelTouch(page){
  const arrowMode=page.getByRole('button',{name:'Use arrow controls'});
  if(await arrowMode.isVisible().catch(()=>false))await arrowMode.tap();
  await page.evaluate(()=>{
    window.__tunnelTouchSmoke=[];
    for(const name of ['pointerdown','pointerup'])document.addEventListener(name,e=>{
      const label=e.target.closest('button')?.getAttribute('aria-label');
      if(label?.includes('Angle the drill'))window.__tunnelTouchSmoke.push({name,label,pointerType:e.pointerType,trusted:e.isTrusted});
    },true);
  });
  for(const direction of ['upward','downward']){
    await page.getByRole('button',{name:'Angle the drill '+direction}).tap({timeout:5000});
    await sleep(350);
  }
  const events=await page.evaluate(()=>window.__tunnelTouchSmoke);
  const verified=['upward','downward'].every(dir=>['pointerdown','pointerup'].every(name=>
    events.some(e=>e.label.endsWith(dir)&&e.name===name&&e.pointerType==='touch'&&e.trusted)));
  if(!verified)throw Error('Trusted tunnel touch pointer events were not observed: '+JSON.stringify(events));
  return events;
}

async function checkHeldSteering(page){
  // WebKit's public automation API can tap, but cannot hold a native touch.
  // Use its trusted mouse pointer to exercise the very same arrow handlers.
  await page.evaluate(()=>{window.__captainTunnelSteerProbe={};});
  const holds=[];
  for(const [direction,sign] of [['upward',-1],['downward',1]]){
    const button=page.getByRole('button',{name:'Angle the drill '+direction});
    const box=await button.boundingBox({timeout:5000});
    if(!box)throw Error('Missing steering button: '+direction);
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    try{
      const pitch=await page.waitForFunction(sign=>{
        const s=window.__captainTunnelSteerProbe;
        return s?.[sign<0?'up':'down']&&s.pitch*sign>.28?{pitch:s.pitch,y:s.y}:false;
      },sign,{timeout:5000});
      holds.push({direction,...await pitch.jsonValue()});
    }finally{await page.mouse.up();}
    await page.waitForFunction(()=>{
      const s=window.__captainTunnelSteerProbe;
      return s&&!s.up&&!s.down&&Math.abs(s.pitch)<.16;
    },null,{timeout:5000});
  }
  return holds;
}

async function run(label,base,game,diagnostic=null,runner=browser,trial=null){
  const context=await runner.newContext(options);
  await context.addInitScript(()=>{try{localStorage.setItem('rosieTunnelOpeningSeen20261123V2','1')}catch{}});
  const page=await context.newPage();const errors=[],assets=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.status()>=400&&/\/(yacht-dash|ember-drill|cosmic-odyssey|briefings)\//.test(r.url()))assets.push(r.status()+' '+r.url())});
  let cdp;
  try{
    await goToCaptain(page,base);
    await page.locator('.captain-fs-yacht').waitFor({state:'visible',timeout:25000});
    await page.locator('.loading-screen').waitFor({state:'hidden',timeout:20000}).catch(()=>{});
    let frame=page.mainFrame(),active;
    if(game==='yacht'||game==='kuroi'){
      const box=page.locator('.captain-fs-yacht');
      const picker=box.locator('.yacht-chapter-picker button');
      await picker.nth(game==='kuroi'?4:1).click({timeout:15000});
      await box.locator('.yacht-cast-off').click();
      await sleep(500);
      await clickIf(page.getByRole('button',{name:/BEGIN MISSION|DEFEND KYOTO/i}));
      active=box.locator(game==='kuroi'?'.yacht-arena-rosie':'.yacht-course.is-underway');
      await active.waitFor({state:'visible',timeout:15000});
    }else if(game==='tunnel'){
      await clickIf(page.locator('.ember-opening-skip'));
      await page.locator('.ember-expedition-launch').click({timeout:15000});
      await sleep(500);await clickIf(page.getByRole('button',{name:/BEGIN MISSION/i}));
      active=page.getByRole('button',{name:'Pause run'});
      await active.waitFor({state:'visible',timeout:15000});
      if(!await active.isEnabled())throw Error('Tunnel run never began');
    }else{
      const iframe=page.locator('iframe[title*="Cosmic Odyssey"]');await iframe.scrollIntoViewIfNeeded();
      frame=await (await iframe.elementHandle()).contentFrame();
      await frame.locator('#start').click({timeout:20000});
      await sleep(500);
      await clickIf(frame.getByRole('button',{name:/BEGIN MISSION/i}));
      await clickIf(page.getByRole('button',{name:/BEGIN MISSION/i}));
      await frame.locator('#veil.hidden').waitFor({state:'attached',timeout:15000});
      active=frame.locator('#board');
    }
    await sleep(game==='cosmic'?100:1800);
    const input=async(cycles=8)=>{
      for(let i=0;i<cycles;i++){const key=game==='tunnel'?(i%2?'ArrowUp':'ArrowDown'):(i%2?'ArrowLeft':'ArrowRight');
        await page.keyboard.down(key);await sleep(480);await page.keyboard.up(key);await sleep(530);}
    };
    if(diagnostic?.startsWith('yacht-ornaments-')){
      const enabled=diagnostic==='yacht-ornaments-reduced';
      const ornament=await page.evaluate(enabled=>{
        const root=document.querySelector('.captain-fs-yacht.is-expanded .yacht-course.is-underway');
        const current=root?.querySelector('.captain-cinematic-current');
        if(!current||!matchMedia('(max-width:680px) and (pointer:coarse) and (orientation:portrait)').matches)
          throw Error('Portrait touch Yacht ornament experiment did not mount');
        let matched=0;
        const visit=rules=>{
          for(const rule of rules){
            if(rule.selectorText?.includes('.captain-fs-yacht.is-expanded .yacht-course.is-underway')&&
              /captain-cinematic-(mist|current)|captain-painted-lantern/.test(rule.selectorText)){
              matched++;
              if(!enabled)rule.selectorText=':not(*)';
            }else if(rule.cssRules)visit(rule.cssRules);
          }
        };
        for(const sheet of document.styleSheets){
          let rules;try{rules=sheet.cssRules;}catch{continue;}
          if(rules)visit(rules);
        }
        const display=getComputedStyle(current).display;
        if(matched!==3||(display==='none')!==enabled)throw Error('Yacht CSS options not distinguishable: '+matched+' '+display);
        return {matched,display,course:[root.clientWidth,root.clientHeight]};
      },enabled);
      const [stats]=await Promise.all([sample(frame,game,5700),input(5)]);
      const stillActive=await active.isVisible();
      const assetErrors=[...new Set(assets)];
      console.log('CAPTAIN_YACHT_ORNAMENTS '+JSON.stringify({trial,enabled,ornament,stats,stillActive,errors,assetErrors}));
      if(!stillActive||!stats.samples||stats.activeMs<4500||errors.length||assetErrors.length)
        throw Error('Matched Yacht sample did not complete active gameplay');
      if(trial<=2)await active.screenshot({path:'artifacts/captain-perf/yacht-ornaments-'+(enabled?'reduced':'control')+'.png',timeout:10000});
      return;
    }
    if(diagnostic){
      const useTrace=!mobile&&(diagnostic==='full'||diagnostic==='isolated');
      const hiddenSiblings=['isolated','active-isolated','active-isolated-no-draw'].includes(diagnostic)
        ?await isolateTunnelPaint(page):0;
      if(trial!==null)await sleep(350);
      if(trial!==null&&!await active.isVisible())throw Error('Tunnel controls disappeared under diagnostic isolation');
      const mural=diagnostic.startsWith('mural-')?await page.evaluate(forceVisible=>{
        const bg=document.querySelector('.captain-arcade-page-background');
        const cabinet=document.querySelector('.captain-fs-tunnel.is-expanded');
        if(!bg||!cabinet||getComputedStyle(bg).visibility!=='hidden')
          throw Error('Portrait fullscreen background suppression did not apply');
        if(forceVisible)bg.style.setProperty('visibility','visible','important');
        return getComputedStyle(bg).visibility;
      },diagnostic==='mural-visible-control'):null;
      const setup=await applyTunnelProbe(page,diagnostic);
      if(useTrace){
        cdp=await context.newCDPSession(page);
        await cdp.send('Tracing.start',{transferMode:'ReturnAsStream',
          categories:'devtools.timeline,disabled-by-default-devtools.timeline.frame,cc,gpu,viz'});
      }
      const [stats,touchEvents]=await Promise.all([sample(frame,game,4600,diagnostic!=='fixed-raster-hook-off'),diagnostic==='touch'?checkTunnelTouch(page):input(4)]);
      const heldPointerSteering=diagnostic==='touch'?await checkHeldSteering(page):null;
      let screenshot=null;
      if(diagnostic==='touch'||(!mobile&&['full','untraced','reduced-backing'].includes(diagnostic))){
        screenshot='artifacts/captain-perf/tunnel-'+(mobile?'webkit':'desktop')+'-'+label+'-'+diagnostic+'.png';
        await page.locator('.ember-canvas').screenshot({path:screenshot,timeout:5000});
      }
      const finalBacking=await page.locator('.ember-canvas').evaluate(c=>[c.width,c.height]);
      const trace=useTrace?await writeTunnelTrace(cdp,'tunnel-'+label+'-'+diagnostic):null;
      const report={label,device:portraitChromium?'Portrait Chromium':mobile?webkitLabel:'Desktop Chromium',diagnostic,trial,hiddenSiblings,setup,finalBacking,stats,trace,screenshot,touchEvents:touchEvents??null,heldPointerSteering,mural,errors,assetErrors:[...new Set(assets)]};
      console.log('CAPTAIN_TUNNEL_TRACE '+JSON.stringify(report));
      if(mobile&&diagnostic==='touch'){
        await page.waitForFunction(()=>{
          const bg=document.querySelector('.captain-arcade-page-background');
          return bg&&getComputedStyle(bg).visibility==='hidden'&&document.querySelector('.captain-fs-tunnel.is-expanded');
        },null,{timeout:5000});
        await page.locator('.captain-exit-fullscreen-toggle').click({timeout:7000});
        await page.waitForFunction(()=>{
          const bg=document.querySelector('.captain-arcade-page-background');
          return bg&&getComputedStyle(bg).visibility==='visible'&&!document.querySelector('.captain-fs-tunnel.is-expanded');
        },null,{timeout:7000});
        const iframe=page.locator('iframe[title*="Cosmic Odyssey"]');
        await iframe.scrollIntoViewIfNeeded();
        const cosmic=await (await iframe.elementHandle()).contentFrame();
        await cosmic.locator('#start').click({timeout:20000});
        await clickIf(cosmic.getByRole('button',{name:/BEGIN MISSION/i}));
        await clickIf(page.getByRole('button',{name:/BEGIN MISSION/i}));
        await cosmic.locator('#veil.hidden').waitFor({state:'attached',timeout:15000});
        console.log('CAPTAIN_FULLSCREEN_SMOKE '+JSON.stringify({exitedTunnel:true,muralRestored:true,cosmicLaunched:true}));
      }
      return;
    }
    if(game==='tunnel')await frame.evaluate(()=>{
      window.__captainTunnelProfile={};
      window.__captainTunnelSteerProbe={};
    });
    // The benchmark's long full-deflection script can drive a healthy drill
    // into hazards before timing ends. Use the same gentle opening segment
    // on both builds; active/continuity checks and held-steering QA stay separate.
    const openingRoute=async()=>{
      for(const key of ['ArrowUp','ArrowDown','ArrowUp','ArrowDown']){
        await page.keyboard.down(key);await sleep(160);await page.keyboard.up(key);await sleep(940);
      }
    };
    const [stats]=await Promise.all([sample(frame,game,game==='tunnel'?6200:8500),game==='tunnel'?openingRoute():input()]);
    const diagnostics=await frame.evaluate(game=>{
      if(game==='tunnel'){
        const canvas=document.querySelector('.ember-canvas'),rect=canvas?.getBoundingClientRect();
        const profile=window.__captainTunnelProfile;
        const runState=window.__captainTunnelSteerProbe;
        delete window.__captainTunnelProfile;
        delete window.__captainTunnelSteerProbe;
        return {runState,canvasPixels:canvas?canvas.width*canvas.height:null,
          canvasSize:canvas?[canvas.width,canvas.height]:null,cssSize:rect?[rect.width,rect.height]:null,
          painterProfile:profile};
      }
      if(game==='cosmic')return {phase:document.querySelector('#veil')?.dataset.phase,title:document.querySelector('#veil-title')?.textContent,lives:document.querySelector('#lives')?.textContent,message:document.querySelector('#message')?.textContent};
      return {};
    },game);
    const stillActive=game==='cosmic'?await frame.locator('#veil.hidden').count()>0:game==='tunnel'?await active.isVisible()&&await active.isEnabled():await active.isVisible();
    const result={label,game,device:portraitChromium?'Portrait Chromium':mobile?webkitLabel:'Desktop Chromium',...stats,diagnostics,stillActive,errors,assetErrors:[...new Set(assets)]};
    console.log('CAPTAIN_BENCHMARK '+JSON.stringify(result));
    results.push(result);
  }catch(e){const result={label,game,error:String(e),errors,assetErrors:[...new Set(assets)]};if(diagnostic){console.log((diagnostic.startsWith('yacht-ornaments-')?'CAPTAIN_YACHT_ORNAMENTS ':'CAPTAIN_TUNNEL_TRACE ')+JSON.stringify({...result,diagnostic,trial}));process.exitCode=1;}else{console.log('CAPTAIN_BENCHMARK '+JSON.stringify(result));results.push(result);}}
  finally{await cdp?.detach().catch(()=>{});await context.close();}
}
async function compareTerrainGrade(browser,base){
  const {build}=await import('esbuild');
  const src=await readFile('src/emberTunnelSculpture.js','utf8');
  const anchor='if(!ready(im))return im;';
  if(src.split(anchor).length!==2)throw Error('Terrain comparison anchor changed');
  const bundle=async(legacy)=>(await build({
    stdin:{contents:legacy?src.replace(anchor,anchor+'filter="none";'):src,resolveDir:process.cwd()+'/src',loader:'js'},
    bundle:true,write:false,format:'iife',platform:'browser',globalName:legacy?'TerrainLiveGrade':'TerrainCachedGrade'
  })).outputFiles[0].text;
  const app=await readFile('src/EmberTunnelDrill.jsx','utf8');
  const assets=Object.fromEntries([...app.matchAll(/(terrain(?:Roof|Floor)\w+):"([^"]+)"/g)].map(([,k,v])=>[k,v]));
  if(Object.keys(assets).length!==10)throw Error('Expected original ten sculptural terrain assets');
  const context=await browser.newContext(options);
  try{
    const page=await context.newPage();
    await page.goto(base,{waitUntil:'domcontentloaded',timeout:30000});
    await page.setContent('<!doctype html><body style="margin:0">');
    for(const legacy of [true,false])await page.addScriptTag({content:await bundle(legacy)});
    const scenes=await page.evaluate(async ({assets,sizes})=>{
      const sources={...TerrainCachedGrade.OG_SCULPTURAL_ASSETS,...assets};
      const images=Object.fromEntries(await Promise.all(Object.entries(sources).map(async ([key,path])=>{
        const img=new Image();
        img.src='/ember-drill/'+path;
        try{await img.decode();return [key,img];}catch(error){throw Error('Terrain asset failed: '+key+' '+path);}
      })));
      const results=[];
      function diff(a,b){
        let abs=0,over12=0,max=0;
        for(let i=0;i<a.length;i+=4){
          const r=Math.abs(a[i]-b[i]),g=Math.abs(a[i+1]-b[i+1]),bl=Math.abs(a[i+2]-b[i+2]);
          abs+=r+g+bl;
          const peak=Math.max(r,g,bl);max=Math.max(max,peak);if(peak>12)over12++;
        }
        const pixels=a.length/4;
        return {meanAbs:abs/(pixels*3),over12Fraction:over12/pixels,max};
      }
      for(const [width,height] of sizes)for(const scroll of [350,1400,3000,5400,5400.63]){
        const views=[],counts=[];
        let stampedDraws=0;
        for(const [kind,renderer] of [['live',TerrainLiveGrade],['cached',TerrainCachedGrade],['stamped',TerrainCachedGrade]]){
          const canvas=document.createElement('canvas');
          canvas.width=width;canvas.height=height;
          canvas.id=kind+'-'+width+'-'+Math.round(scroll*100);
          if(kind==='stamped')canvas.className='ember-canvas';
          const ctx=canvas.getContext('2d');
          if(kind==='stamped'){
            const draw=ctx.drawImage.bind(ctx);
            ctx.drawImage=(source,...args)=>{
              if(source instanceof HTMLCanvasElement&&args.length===2)stampedDraws++;
              return draw(source,...args);
            };
          }
          ctx.fillStyle='#2b1922';ctx.fillRect(0,0,width,height);
          ctx.scale(width/690,height/820);
          counts.push(renderer.paintSculpturalTunnel(ctx,{scroll},images));
          views.push(ctx.getImageData(0,0,width,height).data);
          if(scroll===5400&&width===sizes[0][0])document.body.append(canvas);
        }
        results.push({scroll,width,height,counts,stampedDraws,grade:diff(views[0],views[1]),stamp:diff(views[1],views[2])});
      }
      return {results,filterSupported:typeof document.createElement('canvas').getContext('2d').filter==='string'};
    },{assets,sizes:mobile?[[752,828],[414,455]]:[[1056,838],[739,587]]});
    console.log('CAPTAIN_TERRAIN_VISUAL '+JSON.stringify(scenes));
    if(scenes.results.some(x=>x.counts.some(n=>n!==x.counts[0])))throw Error('Terrain control and candidate did not draw matched geometry');
    for(const width of new Set(scenes.results.map(x=>x.width))){
      if(!scenes.results.some(x=>x.width===width&&x.stampedDraws>0))throw Error('Terrain stamp path was not exercised at '+width);
    }
    for(const kind of ['live','cached','stamped']){
      const width=scenes.results[0].width;
      await page.locator('#'+kind+'-'+width+'-540000').screenshot({path:'artifacts/captain-perf/terrain-'+kind+'-5400.png',timeout:10000});
    }
    if(scenes.results.some(x=>(x.stamp.meanAbs>1||x.stamp.over12Fraction>.02)))throw Error('Terrain stamp caused a visible-pixel regression');
  }finally{await context.close();}
}

try{
  await mkdir('artifacts/captain-perf',{recursive:true});
  for(const game of ['yacht','kuroi','tunnel','cosmic'])for(const [label,base] of Object.entries(targets))await run(label,base,game);
  if(!mobile&&process.env.QA_TUNNEL_TRACE!=='0'){
    for(const [label,base] of Object.entries(targets))await run(label,base,'tunnel','full');
    await run('candidate',targets.candidate,'tunnel','isolated');
    for(const [i,probe] of ['control','direct-stamps','no-images','no-shapes','no-clips','no-draw','hook-off','direct-stamps','control'].entries()){
      await run('candidate',targets.candidate,'tunnel','fixed-raster-'+probe,browser,i+1);
    }
  }
  if(process.env.QA_TUNNEL_TRACE!=='0'){
    for(const probe of ['untraced','reduced-backing','no-draw'])await run('candidate',targets.candidate,'tunnel',probe);
    try{await referenceCadence(browser,targets.candidate);}catch(error){
      console.log('CAPTAIN_REFERENCE '+JSON.stringify({device:portraitChromium?'Portrait Chromium':mobile?webkitLabel:'Desktop Chromium',error:String(error)}));
      process.exitCode=1;
    }
    if(mobile){
      try{await compareTerrainGrade(browser,targets.candidate);}
      catch(error){
        console.log('CAPTAIN_TERRAIN_VISUAL '+JSON.stringify({error:String(error)}));
        process.exitCode=1;
      }
      // Use a clean WebKit process for trusted touch so prior heavy pages
      // cannot contaminate startup or close the touch probe's browser.
      await browser.close().catch(()=>{});
      let yachtRunner;
      try{
        yachtRunner=await webkit.launch({headless:true});
        for(const [i,probe] of ['reduced','control','control','reduced'].entries())
          await run('candidate',targets.candidate,'yacht','yacht-ornaments-'+probe,yachtRunner,i+1);
      }finally{await yachtRunner?.close().catch(()=>{});}
      let pairRunner;
      try{
        pairRunner=await webkit.launch({headless:true});
        // Four trials share one runner, but each opens a fresh browser
        // context. Reverse ordering in the second pair to reduce time bias.
        for(const [index,probe] of ['mural-stamps','mural-direct-stamps','mural-direct-stamps','mural-stamps'].entries()){
          await run('candidate',targets.candidate,'tunnel',probe,pairRunner,index+1);
        }
      }catch(error){
        console.log('CAPTAIN_TUNNEL_TRACE '+JSON.stringify({label:'candidate',diagnostic:'active-pairs',error:String(error)}));
        process.exitCode=1;
      }finally{await pairRunner?.close().catch(()=>{});}
      let touchRunner;
      try{
        touchRunner=await webkit.launch({headless:true});
        await run('candidate',targets.candidate,'tunnel','touch',touchRunner);
      }catch(error){
        console.log('CAPTAIN_TUNNEL_TRACE '+JSON.stringify({label:'candidate',diagnostic:'touch',error:String(error)}));
        process.exitCode=1;
      }finally{await touchRunner?.close().catch(()=>{});}
    }
  }
  if(!mobile){
    try{await compareTerrainGrade(browser,targets.candidate);}
    catch(error){
      console.log('CAPTAIN_TERRAIN_VISUAL '+JSON.stringify({error:String(error)}));
      process.exitCode=1;
    }
  }
}finally{await browser.close();await mkdir('artifacts/captain-perf',{recursive:true});await writeFile('artifacts/captain-perf/results.json',JSON.stringify(results,null,2));}
if(results.some(r=>r.error||(!r.stillActive&&!(r.game==='cosmic'&&['lose','win','level-clear'].includes(r.diagnostics?.phase)))||!r.visible||!r.samples||r.activeMs<(r.game==='tunnel'?5500:2000)||(r.game==='tunnel'&&r.endedPhase)||r.errors.length||r.assetErrors.length))process.exitCode=1;
