/* Shared Gamepad API adapter for the Captain arcade. Standard mapping only. */
(function(g){
"use strict";
const names={a:0,b:1,x:2,y:3,lb:4,rb:5,lt:6,rt:7,back:8,start:9,up:12,down:13,left:14,right:15};
const sign=v=>Math.abs(v||0)>=.27?Math.sign(v):0;
function direction(x,y){if(!sign(x)&&!sign(y))return null;return Math.abs(x)>Math.abs(y)?x>0?"right":"left":y>0?"down":"up";}
function read(p){
 const buttons=Object.fromEntries(Object.entries(names).map(([k,i])=>{const b=p.buttons[i];return [k,!!(b&&(typeof b==="number"?b>=.5:b.pressed||b.value>=.5))]}));
 const dx=+buttons.right-+buttons.left,dy=+buttons.down-+buttons.up,dp=dx||dy;
 const x=dp?dx:sign(p.axes[0]),y=dp?dy:sign(p.axes[1]);
 return {buttons,x,y,move:dp?direction(dx,dy):direction(p.axes[0]||0,p.axes[1]||0),aim:direction(p.axes[2]||0,p.axes[3]||0)};
}
const neutral=f=>!f.x&&!f.y&&!f.aim&&!Object.values(f.buttons).some(Boolean);
const edges=(f,p)=>Object.fromEntries(Object.keys(names).map(k=>[k,f.buttons[k]&&!p?.buttons[k]]));
function repeatAxis(state,v,now,delay=320){if(!v){state.value=0;state.next=0;return 0;}if(v!==state.value||now>=state.next){state.value=v;state.next=now+delay;return v;}return 0;}
// Shared menu mappings (edge-triggered): both sticks, D-pad and bumpers navigate.
const menuStep=f=>{
 if(f.pressed?.lb)return -1;if(f.pressed?.rb)return 1;
 const previous=f.previous||{};
 if(f.x&&f.x!==previous.x)return f.x;
 if(f.y&&f.y!==previous.y)return f.y;
 if(f.aim&&f.aim!==previous.aim)return f.aim==="left"||f.aim==="up"?-1:1;
 return 0;
};
const confirm=f=>!!(f.pressed?.a||f.pressed?.y||f.pressed?.start);
const back=f=>!!(f.pressed?.b||f.pressed?.back);
function menu(frame,root,{fallback=0}={}){
 if(!root)return false;
 const buttons=Array.from(root.querySelectorAll('button')).filter(b=>!b.disabled&&!b.hidden&&b.getClientRects().length);
 if(!buttons.length)return false;
 const current=buttons.indexOf(root.ownerDocument.activeElement),step=menuStep(frame);
 if(step){const i=current<0?(step>0?0:buttons.length-1):(current+step+buttons.length)%buttons.length;buttons[i].focus({preventScroll:true});return true;}
 if(confirm(frame)){(buttons[current>=0?current:Math.max(0,Math.min(fallback,buttons.length-1))]).click();return true;}
 return false;
}
const d=g.document,entries=new Set();let selected=null,owner=null,padIndex=null,previous=null,armed=false,raf=0;
function visible(r){if(!r.isConnected||!r.getClientRects().length)return false;const b=r.getBoundingClientRect();return b.bottom>0&&b.right>0&&b.top<g.innerHeight&&b.left<g.innerWidth;}
function choose(){
 if(d.hidden||!d.hasFocus()||d.activeElement?.tagName==="IFRAME")return null;
 const fs=d.fullscreenElement||d.webkitFullscreenElement,all=[...entries],expanded=all.filter(e=>e.root.closest(".captain-fullscreen-frame")?.classList.contains("is-expanded"));
 const modal=all.find(e=>e.root.matches?.("dialog[open]"));
 if(modal&&visible(modal.root))return modal;
 const scope=fs?all.filter(e=>fs.contains(e.root)):expanded.length?expanded:all;
 const focus=d.activeElement;if(focus?.closest("input,textarea,[contenteditable=true]"))return null;
 const focused=scope.find(e=>focus!==d.body&&(e.root.contains(focus)||(e.root.closest(".captain-fullscreen-frame")&&focus?.closest?.(".captain-fullscreen-frame")===e.root.closest(".captain-fullscreen-frame"))));
 if(focused&&visible(focused.root))return focused;
 if(selected&&scope.includes(selected)&&visible(selected.root))return selected;
 if(scope.length===1&&visible(scope[0].root))return scope[0];
 if(focus&&focus!==d.body&&focus!==d.documentElement)return null;
 const area=e=>{const b=e.root.getBoundingClientRect();return Math.max(0,Math.min(b.bottom,g.innerHeight)-Math.max(b.top,0))*Math.max(0,Math.min(b.right,g.innerWidth)-Math.max(b.left,0));};
 return scope.filter(e=>visible(e.root)).sort((a,b)=>area(b)-area(a))[0]||null;
}
function release(){if(owner){owner.root.removeAttribute("data-gamepad");owner.release?.();}owner=null;padIndex=null;previous=null;armed=false;}
function pointer(e){selected=[...entries].find(v=>v.root.contains(e.target))||null;}
function focus(e){const found=[...entries].find(v=>v.root.contains(e.target)||(v.root.closest(".captain-fullscreen-frame")&&e.target?.closest?.(".captain-fullscreen-frame")===v.root.closest(".captain-fullscreen-frame")));if(found)selected=found;else if(e.target!==d.body&&e.target!==d.documentElement&&!e.target?.closest(".yacht-victory-overlay,.ember-victory-fullscreen"))selected=null;}
function poll(now){raf=0;if(!entries.size)return;try{
 const next=choose();let pads=[];try{pads=Array.from(g.navigator.getGamepads?.()||[]).filter(p=>p?.connected&&p.mapping==="standard");}catch(_){}
 const pad=pads.find(p=>p.index===padIndex)||pads[0];
 if(!next||!pad){release();return;}
 if(owner!==next||padIndex!==pad.index){release();owner=next;padIndex=pad.index;owner.root.setAttribute("data-gamepad","connected");}
 const current=read(pad);if(!armed){if(neutral(current)){armed=true;previous=current;}return;}
 const frame={...current,previous,pressed:edges(current,previous),now};previous=current;owner.input(frame);
 }finally{if(entries.size&&!raf)raf=g.requestAnimationFrame(poll);}}
function subscribe(root,input,onRelease){
 if(!root||typeof g.navigator?.getGamepads!=="function")return()=>{};
 const e={root,input,release:onRelease};entries.add(e);
 if(entries.size===1){d.addEventListener("pointerdown",pointer,true);d.addEventListener("focusin",focus,true);d.addEventListener("visibilitychange",release);g.addEventListener("blur",release);g.addEventListener("gamepaddisconnected",release);raf=g.requestAnimationFrame(poll);}
 return()=>{if(owner===e)release();if(selected===e)selected=null;entries.delete(e);if(!entries.size){if(raf)g.cancelAnimationFrame(raf);raf=0;d.removeEventListener("pointerdown",pointer,true);d.removeEventListener("focusin",focus,true);d.removeEventListener("visibilitychange",release);g.removeEventListener("blur",release);g.removeEventListener("gamepaddisconnected",release);}};
}
// Remotes that emit keyboard arrows/OK rather than the Gamepad API also work.
d?.addEventListener("keydown",event=>{
 const target=event.target,root=target?.closest?.(".captain-pause-menu,.yacht-victory-actions,.yacht-result-actions,.ember-victory-actions,dialog[data-captain-briefing]");
 if(!root)return;
 const key=event.key,step=key==="ArrowLeft"||key==="ArrowUp"?-1:key==="ArrowRight"||key==="ArrowDown"?1:0;
 const ok=key==="Enter"||key===" "||event.code==="Space";
 if(!step&&!ok)return;
 if(event.repeat&&ok){event.preventDefault();event.stopImmediatePropagation();return;}
 event.preventDefault();event.stopImmediatePropagation();
 menu({x:step,y:0,previous:{},pressed:{a:ok}},root);
},true);
g.RosieGamepad={read,neutral,edges,repeatAxis,subscribe,menuStep,confirm,back,menu};
})(globalThis);
