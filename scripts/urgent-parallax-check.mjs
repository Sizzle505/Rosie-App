import { webkit } from 'playwright';
import { build } from 'esbuild';
import { readFile, mkdir } from 'node:fs/promises';
const base = process.env.QA_CANDIDATE || 'http://127.0.0.1:4173';
const src = await readFile('src/emberNewBackgrounds.js','utf8');
const anchor = 'const target=c.canvas;\n if(typeof window';
if (!src.includes(anchor)) throw Error('Missing comparison anchor');
const buildRenderer = async (legacy) => (await build({
 stdin:{contents:legacy?src.replace(anchor,'return false;\n '+anchor):src,resolveDir:process.cwd()+'/src',loader:'js'},
 bundle:true,write:false,format:'iife',platform:'browser',globalName:legacy?'OldParallax':'BandParallax'
})).outputFiles[0].text;
const browser=await webkit.launch();
try {
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
 await page.goto(base,{waitUntil:'domcontentloaded',timeout:15000});
 await page.setContent('<!doctype html><style>canvas{display:block}</style><body>');
 for(const legacy of [true,false]) await page.addScriptTag({content:await buildRenderer(legacy)});
 const figures=await page.evaluate(async()=>{
   const urls=BandParallax.NEW_EMBER_BACKGROUND_ART;
   const keys=['bg02','bg07','bg09'];
   const assets={};
   await Promise.all(keys.map(async key=>{
    const img=new Image();img.src='/ember-drill/'+urls[key];await img.decode();assets[key]=img;
   }));
   const samples=[];
   for(const [width,height] of [[338,373],[752,828]]) for(const [stageIndex,scroll] of [[0,450],[0,1850],[1,420],[1,2250],[4,1600]]){
    const ids=[],buffers=[];
    for(const [name,renderer] of [['direct',OldParallax],['band',BandParallax]]){
      const canvas=document.createElement('canvas');
      canvas.className='ember-canvas';canvas.id=name+'-'+width+'-'+scroll;
      canvas.width=width;canvas.height=height;document.body.append(canvas);ids.push(canvas.id);
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#233442';ctx.fillRect(0,0,width,height);
      ctx.setTransform(width/690,0,0,height/820,0,0);
      renderer.paintNewBackgroundParallax(ctx,{stageIndex,scroll,time:4,duration:30},assets,690,820);
      await new Promise(r=>setTimeout(r,35));
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#233442';ctx.fillRect(0,0,width,height);ctx.restore();
      renderer.paintNewBackgroundParallax(ctx,{stageIndex,scroll,time:4,duration:30},assets,690,820);
      buffers.push(ctx.getImageData(0,0,width,height).data);
    }
    let sum=0,over12=0,moved=0,max=0;
    for(let i=0;i<buffers[0].length;i+=4){
      let peak=0;for(let k=0;k<3;k++){const d=Math.abs(buffers[0][i+k]-buffers[1][i+k]);sum+=d;peak=Math.max(peak,d);}
      if(peak>12)over12++;max=Math.max(max,peak);
      if(buffers[0][i]!==35||buffers[0][i+1]!==52||buffers[0][i+2]!==66)moved++;
    }
    samples.push({width,height,stageIndex,scroll,mean:sum/(width*height*3),over12:over12/(width*height),max,overlayPixels:moved,ids});
   }
   return samples;
 });
 console.log('CAPTAIN_PARALLAX_VISUAL '+JSON.stringify({figures}));
 // Some legal positions intentionally have almost no art in view. Require
 // an observable sample from each world and resolution, not every position.
 const observed=[338,752].every(width=>[0,1,4].every(stageIndex=>
   figures.some(f=>f.width===width&&f.stageIndex===stageIndex&&f.overlayPixels>=100)));
 if(!observed||figures.some(f=>f.mean>0.8||f.over12>.01))process.exitCode=1;
 await mkdir('artifacts/captain-perf/parallax',{recursive:true});
 for(const sample of figures.filter(x=>x.width===752)) for(const id of sample.ids){
   await page.locator('#'+id).screenshot({path:'artifacts/captain-perf/parallax/'+id+'.png'});
 }
}finally{await browser.close();}
