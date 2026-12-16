// Diagnostic-only rAF sampling; never imported for a clean test.
const config=window.ST_DIAGNOSTIC;
if(config?.fps){
  let active=false,frame=0,last=0,paintAt=0,movingUntil=0,kind='idle',journey=false;
  const recent=[],motion=[];
  let overlay,text;
  function start(){
    if(active)return;active=true;
    overlay=document.createElement('div');
    overlay.setAttribute('aria-hidden','true');
    overlay.id='diagnostic-fps';
    overlay.style.cssText='position:fixed;left:max(8px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));z-index:2147483640;pointer-events:none;contain:strict;width:190px;height:'+(config.research?91:76)+'px;box-sizing:border-box;padding:7px 9px;border-radius:6px;background:#10251eea;color:#e8fff0;font:11px/15px ui-monospace,monospace;white-space:pre;isolation:isolate;transform:translateZ(0)';
    text=document.createTextNode('Sampling frame cadence…');overlay.append(text);document.body.append(overlay);
    frame=requestAnimationFrame(sample);
  }
  function mark(type){
    const now=performance.now();
    if(now>movingUntil&&!journey)motion.length=0;
    kind=type;movingUntil=now+350;
  }
  function stats(list){
    if(!list.length)return null;
    const values=list.map(x=>x.dt).sort((a,b)=>a-b),n=values.length;
    const avg=values.reduce((a,b)=>a+b,0)/n;
    const low=values.slice(-Math.max(1,Math.ceil(n*.01)));
    return {fps:1000/avg,p95:values[Math.ceil(n*.95)-1],low:1000/(low.reduce((a,b)=>a+b,0)/low.length)};
  }
  function sample(now){
    if(document.hidden){last=0;frame=0;return;}
    if(last){
      const dt=now-last;
      if(dt>0){
        recent.push({at:now,dt});
        while(recent.length&&recent[0].at<now-2000)recent.shift();
        if(journey||now<=movingUntil){
          motion.push({at:now,dt});
          while(motion.length>1500||(motion.length&&motion[0].at<now-5000))motion.shift();
        }
      }
    }
    last=now;
    if(now-paintAt>=500){
      paintAt=now;const r=stats(recent),m=stats(motion);
      const fmt=(v,d=0)=>Number.isFinite(v)?v.toFixed(d):'--';
      const moving=journey||now<=movingUntil;
      text.nodeValue='FPS '+fmt(r?.fps)+'  p95 '+fmt(r?.p95,1)+'ms\n'+
        (moving?'ACTIVE ':'LAST ')+kind.toUpperCase()+'\n'+
        'FPS '+fmt(m?.fps)+'  1% low '+fmt(m?.low)+'\n'+
        'p95 '+fmt(m?.p95,1)+'ms  n='+motion.length+(config.research?'\n'+(document.documentElement.dataset.opticsBackend||'INITIALIZING').slice(0,29):'');
    }
    frame=requestAnimationFrame(sample);
  }
  window.addEventListener('scroll',()=>mark(journey?'navigation':'scroll'),{passive:true});
  document.addEventListener('st:anchor-start',()=>{motion.length=0;journey=true;mark('navigation')});
  document.addEventListener('st:anchor-end',()=>{journey=false;mark('navigation')});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;last=0;recent.length=0;motion.length=0;}else if(active&&!frame){frame=requestAnimationFrame(sample)}});
  document.addEventListener('st:scene-visible',start,{once:true});
  if(!document.documentElement.classList.contains('booting'))start();
}
