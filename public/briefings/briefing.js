/* Shared responsive, one-time-per-page Captain briefing. */
(() => {
  const seen = new Set();
  let pending = false;
  const titles = {yacht:"The Emperor’s Regatta",kuroi:"Kuroi’s Last Charge",tunnel:"The Lost City of Canis Aeterna",cosmic:"Cosmic Odyssey"};
  window.RosieBriefing = {
    markSeen(key) { if(titles[key])seen.add(key); },
    present(key, onContinue) {
      if (seen.has(key) || !titles[key]) return false;
      if (pending) return true;
      pending = true;
      const previousFocus=document.activeElement;
      const dialog = document.createElement("dialog");
      dialog.setAttribute("aria-label", titles[key] + " briefing");
      dialog.setAttribute("data-captain-briefing","");
      dialog.style.cssText = "position:fixed;inset:0;margin:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;box-sizing:border-box;border:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);background:#080d20;color:#ffe5a1;z-index:2147483647;overflow:hidden";
      const wrap=document.createElement("div");
      wrap.style.cssText="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;width:100%;gap:6px;min-height:0";
      const picture=document.createElement("picture");
      picture.style.cssText="display:flex;flex:1;min-height:0;min-width:0;width:100%;align-items:center;justify-content:center;overflow:hidden";
      const source=document.createElement("source");
      source.media="(orientation: portrait) and (max-width: 850px)";
      source.srcset="/briefings/"+key+"-iphone.webp";
      const img=document.createElement("img");
      img.src="/briefings/"+key+"-desktop.webp";
      img.alt=titles[key]+" — mission and controls";
      img.style.cssText="display:block;width:100%;height:100%;object-fit:contain;min-height:0;min-width:0";
      picture.append(source,img);
      const button=document.createElement("button");
      button.type="button";button.textContent=key==="kuroi"?"DEFEND KYOTO":"BEGIN MISSION";
      button.style.cssText="flex:none;min-height:44px;margin:0 8px 8px;padding:8px 30px;border:2px solid #d8a743;border-radius:12px;background:linear-gradient(#252e50,#11152c);color:#ffe5a1;font:700 15px Georgia,serif;letter-spacing:.06em;cursor:pointer";
      wrap.append(picture,button);dialog.append(wrap);
      // Already-fullscreen launches (Kuroi and Tunnel after its film) stay in the fullscreen tree.
      (document.fullscreenElement||document.webkitFullscreenElement||document.body).append(dialog);
      let unsubscribe;
      function finish(){if(!pending)return;seen.add(key);pending=false;unsubscribe?.();if(dialog.open&&dialog.close)dialog.close();dialog.remove();previousFocus?.focus?.({preventScroll:true});onContinue();}
      button.addEventListener("click",finish,{once:true});
      dialog.addEventListener("cancel",e=>e.preventDefault());
      dialog.addEventListener("keydown",e=>{e.stopPropagation();if(e.key==="Escape")e.preventDefault();});
      dialog.addEventListener("pointerdown",e=>e.stopPropagation());
      dialog.addEventListener("pointerup",e=>e.stopPropagation());
      try{dialog.showModal();}catch{dialog.setAttribute("open","");}
      button.focus({preventScroll:true});
      unsubscribe=window.RosieGamepad?.subscribe(dialog,frame=>{
        if(window.RosieGamepad.confirm(frame)||window.RosieGamepad.back(frame)||frame.pressed.x)finish();
      });
      return true;
    }
  };
})();

