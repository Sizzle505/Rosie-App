import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {yachtPickupArtPaths,yachtWaveFor,yachtRunSeconds} from "../src/yachtDashExpansion.js";
test("each lane voyage warms every possible cargo and hazard sprite",()=>{for(const id of ["sakura","typhoon","moonlight","emperor"]){const paths=yachtPickupArtPaths(id);assert.equal(paths.length,new Set(paths).size);for(const p of paths)assert.ok(fs.existsSync("public"+p),p);for(let i=0;i<100;i++)for(const item of yachtWaveFor(id,i,()=>1))if(item.asset)assert.ok(paths.includes(item.asset));}});
test("voyage pacing remains unchanged",()=>assert.deepEqual([0,1,2,3,4].map(yachtRunSeconds),[50,50,60,75,90]));
