// Re-bundle the approved Tunnel openings from verified immutable Rosie production builds.
// The original 48-second soundtrack is muxed into each H.264 video. SHA256 verification
// prevents a missing, substituted, or expired source from shipping a broken introduction.
// Desktop (wide/landscape) screens play the landscape re-edit of the opening film
// (Mitchell, 2026-11-28; restored to the operative build 2026-12-26); phones keep
// the portrait film. The desktop film is fetched from the immutable deployment that
// first shipped it (dpl_3f4TtiAr7MhXr28qBSuij5YSVPFn), the same pinning pattern as
// the portrait film below.
import {createHash} from "node:crypto";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {join} from "node:path";
const FILMS=[
  {
    urls:["https://rosie-app-gelogtwbq-apex-7488.vercel.app/ember-drill/rosie-tunnel-opening.mp4"],
    expected:"bfeaf6b48ece51b27dbe106d337ba1b2678b31ce6d500dc4bce380e7c23b60d4",
    dest:join(process.cwd(),"public/ember-drill/rosie-tunnel-opening.mp4"),
  },
  {
    // Primary: the immutable deployment that first shipped the desktop film.
    // Fallback: TeddyVerse production, which serves the identical film under
    // the cinematics exception. The SHA256 check decides; a source that does
    // not match is skipped, never shipped.
    urls:[
      "https://rosie-app-lkj58uce3-apex-7488.vercel.app/ember-drill/rosie-tunnel-opening-desktop.mp4",
      "https://teddyverse26.vercel.app/ember-drill/rosie-tunnel-opening-desktop.mp4",
    ],
    expected:"d1c057fa2d9e190382a777b15f2e35b3d93698c739eb536a97209d3d9d1a07a2",
    dest:join(process.cwd(),"public/ember-drill/rosie-tunnel-opening-desktop.mp4"),
  },
];
for(const {urls,expected,dest} of FILMS){
  let file;
  try { file=await readFile(dest); } catch{}
  if(!file || createHash("sha256").update(file).digest("hex")!==expected){
    file=null;
    for(const url of urls){
      const response=await fetch(url).catch(()=>null);
      if(!response || !response.ok)continue;
      const candidate=Buffer.from(await response.arrayBuffer());
      if(createHash("sha256").update(candidate).digest("hex")===expected){ file=candidate; break; }
    }
    if(!file)throw Error("Approved Tunnel opening download failed or hash mismatch; refusing to deploy");
    await mkdir(join(process.cwd(),"public/ember-drill"),{recursive:true});
    await writeFile(dest,file);
  }
  console.log("Verified approved Tunnel opening: "+file.byteLength+" bytes");
}
