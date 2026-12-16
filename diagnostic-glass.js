const phases = ['day','dawn','evening','night'];
const assetRoot = new URL('./assets/glass-diagnostic/', import.meta.url);
const assets = ['rim-nav.png','rim-time.png','rim-rail.png','rim-small.png'];
export function createDiagnosticGlass(style) {
  const hosts = new Map(), cleanups = [];
  let enabled = false, disposed = false, frame = 0, assetPreparation;
  const scenic = style === 'scenic';
  const selector = '[data-glass-host]';
  const scene = document.querySelector('.site-scenery');
  function sync() {
    frame = 0;
    if (!enabled || disposed || !scenic) return;
    const plate = scene?.querySelector('[data-phase-plate="day"] img');
    if (!plate) return;
    const rect = plate.getBoundingClientRect();
    const scale = Math.max(rect.width/1672, rect.height/941);
    const w = 1672*scale, h = 941*scale;
    const x = rect.left + (rect.width-w)*.5;
    const y = rect.top + (rect.height-h)*.52;
    const changes = [];
    for (const [host, optic] of hosts) {
      const r = optic.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const values = [w,h,x-r.left,y-r.top].map(v=>Math.round(v*10)/10+'px');
      const key = values.join('/');
      if (key !== optic.dataset.sceneGeometry) changes.push([optic,values,key]);
    }
    for (const [optic, values, key] of changes) {
      ['w','h','x','y'].forEach((name,i)=>optic.style.setProperty('--diag-scene-'+name,values[i]));
      optic.dataset.sceneGeometry = key;
    }
  }
  function schedule() {
    if (scenic && enabled && !disposed && !frame) frame = requestAnimationFrame(sync);
  }
  const ro = scenic && typeof ResizeObserver==='function' ? new ResizeObserver(schedule) : null;
  function on(target,name,fn) {
    target?.addEventListener(name,fn,{passive:true});
    cleanups.push(()=>target?.removeEventListener(name,fn));
  }
  if (scenic) {
    ro?.observe(scene);
    on(window,'resize',schedule);
    on(window.visualViewport,'resize',schedule);
    on(document,'st:language',schedule);
    on(document,'st:scene-visible',schedule);
    document.fonts?.ready.then(schedule);
  }
  function create(host) {
    const optic = document.createElement('span');
    optic.className = 'glass-optic glass-optic--simulated';
    optic.setAttribute('aria-hidden','true');
    if (scenic) {
      const layer = document.createElement('span');
      layer.className = 'diag-glass-scene';
      for (const phase of phases) {
        const image = document.createElement('span');
        image.className = 'scene-'+phase;
        layer.append(image);
      }
      optic.append(layer);
    }
    const rim = document.createElement('span');
    rim.className = 'diag-glass-rim';
    optic.append(rim);
    host.prepend(optic);
    host.dataset.glassState = 'ready';
    host.dataset.glassBackend = 'Prebaked '+style;
    hosts.set(host, optic);
    ro?.observe(host);
    if (scenic) on(host,'transitionend',schedule);
  }
  function remove(host, optic) {
    ro?.unobserve(host);
    optic.remove();
    delete host.dataset.glassState;
    delete host.dataset.glassBackend;
    hosts.delete(host);
  }
  function refresh(value = true) {
    if (disposed) return false;
    enabled = value;
    let changed = false;
    for (const [host, optic] of hosts) {
      if (!enabled || !host.isConnected) { remove(host,optic); changed=true; }
    }
    if (enabled) {
      for (const host of document.querySelectorAll(selector)) {
        if (!hosts.has(host)) { create(host); changed=true; }
      }
      schedule();
    }
    return changed;
  }
  async function prepare({signal}={}) {
    if (signal?.aborted || disposed) return false;
    if (!enabled || style === 'css') return true;
    if (!assetPreparation) {
      const names = scenic ? [...assets,...phases.map(p=>'scene-'+p+'.webp')] : assets;
      assetPreparation = Promise.all(names.map(async name=>{
        const image = new Image();
        image.decoding='async';
        image.src=new URL(name,assetRoot).href;
        try { await image.decode(); return image.naturalWidth>0; } catch { return false; }
      })).then(values=>values.every(Boolean));
    }
    const ok = await assetPreparation;
    if (!ok) assetPreparation=undefined;
    if (scenic && enabled) sync();
    return ok&&!signal?.aborted&&!disposed;
  }
  return {refresh,prepare,destroy(){
    disposed=true;enabled=false;
    if(frame)cancelAnimationFrame(frame);
    ro?.disconnect();
    for(const fn of cleanups)fn();
    for(const [host,optic] of hosts)remove(host,optic);
  }};
}
