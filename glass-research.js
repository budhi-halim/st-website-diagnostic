import {LIQUID_MAP} from './glass-research-map.js';
import {createGpuGlass} from './glass-research-gpu.js?v=optics20261216a';
const SVG='http://www.w3.org/2000/svg';
const node=(tag,attrs,parent)=>{const el=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs||{}))el.setAttribute(k,String(v));parent?.append(el);return el};
function loadImage(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src})}
export function createResearchGlass(mode){
  if(mode.startsWith('glass-gpu-'))return createGpuGlass(mode,LIQUID_MAP);
  const type=mode.slice('glass-real-'.length), root=document.documentElement;
  const hosts=new Map(),filters=new Map(),disposers=[];
  let enabled=false,disposed=false,preparation,timeout=0,moving=false,journey=false;
  const svg=node('svg',{width:0,height:0,'aria-hidden':'true'});
  svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none;overflow:hidden';
  const defs=node('defs',{},svg);document.body.append(svg);
  let map=LIQUID_MAP,edges=null;
  function label(value){root.dataset.opticsBackend=value}
  label('NATIVE '+type.toUpperCase());
  function filter(scale,edge){
    const key=scale+(edge||'');
    if(filters.has(key))return filters.get(key);
    const id='st-optic-'+type+'-'+key;
    const tight=!['shared','budget','motion'].includes(type);
    const f=node('filter',{id,'color-interpolation-filters':'sRGB',...(tight?{x:'0%',y:'0%',width:'100%',height:'100%'}:{})},defs);
    let input='SourceGraphic';
    if(type==='fused'){
      node('feGaussianBlur',{in:input,stdDeviation:1.25,result:'soft'},f);
      const bright=node('feComponentTransfer',{in:'soft',result:'lit'},f);
      for(const c of ['R','G','B'])node('feFunc'+c,{type:'linear',slope:1.035},bright);
      input='lit';
    }
    const source=node('feImage',{result:'map',href:edge?edges?.[edge]||map:map,preserveAspectRatio:'none'},f);
    node('feDisplacementMap',{in:input,in2:'map',xChannelSelector:'R',yChannelSelector:'G',scale},f);
    const chain=['shared','tight','budget','motion'].includes(type)?'blur(1.25px) brightness(1.035) ':'';
    const value=chain+'url(#'+id+')';
    const result={value,source,edge};filters.set(key,result);return result;
  }
  function apply(el,value){el.style.backdropFilter=value;el.style.webkitBackdropFilter=value}
  function isPrimary(host){
    const kind=host.dataset.glassHost,desktop=document.querySelector('[data-glass-host=navigation]')?.getBoundingClientRect().width>0;
    return desktop?['navigation','chapters'].includes(kind):['time','menu'].includes(kind);
  }
  function state(host,record){
    const real=type==='budget'?isPrimary(host):type==='motion'?!moving:true;
    record.optic.classList.toggle('is-simulated',!real);
    host.dataset.glassBackend=real?'Native SVG '+type:'CSS simulated';
  }
  function create(host){
    const optic=document.createElement('span');optic.className='glass-optic glass-optic--research';optic.setAttribute('aria-hidden','true');
    const pane=document.createElement('span');pane.className='research-pane';optic.append(pane);
    const rim=document.createElement('span');rim.className='research-rim';optic.append(rim);
    const scale=['language','menu'].includes(host.dataset.glassHost)?96:140;
    if(type==='edge'){
      for(const edge of ['top','bottom','left','right']){
        const strip=document.createElement('span');strip.className='research-strip '+edge;
        apply(strip,filter(scale,edge).value);pane.append(strip);
      }
    }else apply(pane,filter(scale).value);
    host.prepend(optic);host.dataset.glassState='ready';
    const record={optic,pane};hosts.set(host,record);state(host,record);
  }
  function refresh(value=true){
    if(disposed)return false;enabled=value;let changed=false;
    for(const [host,r] of hosts)if(!enabled||!host.isConnected){r.optic.remove();delete host.dataset.glassState;delete host.dataset.glassBackend;hosts.delete(host);changed=true}
    if(enabled)for(const host of document.querySelectorAll('[data-glass-host]'))if(!hosts.has(host)){create(host);changed=true}
    return changed;
  }
  function setMoving(next){
    if(moving===next)return;moving=next;for(const [host,r] of hosts)state(host,r);
    label(moving?'MOTION: CSS simulated':'MOTION: native SVG');
  }
  function stopLater(){clearTimeout(timeout);timeout=setTimeout(()=>{if(!journey)setMoving(false)},180)}
  function on(el,event,fn){el.addEventListener(event,fn,{passive:true});disposers.push(()=>el.removeEventListener(event,fn))}
  if(type==='motion'){
    on(window,'scroll',()=>{if(enabled){setMoving(true);stopLater()}});
    on(document,'st:anchor-start',()=>{journey=true;setMoving(true);clearTimeout(timeout)});
    on(document,'st:anchor-end',()=>{journey=false;stopLater()});
  }
  if(type==='budget')on(window,'resize',()=>{for(const [host,r] of hosts)state(host,r)});
  async function prepare({signal}={}){
    if(!preparation)preparation=(async()=>{
      try{
        const im=await loadImage(LIQUID_MAP);
        if(type==='mini'){
          const c=document.createElement('canvas');c.width=c.height=16;
          const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,16,16);map=c.toDataURL('image/png');
        }
        if(type==='edge'){
          edges={};
          for(const [name,x,y,w,h] of [['top',0,0,64,12],['bottom',0,52,64,12],['left',0,12,12,40],['right',52,12,12,40]]){
            const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,x,y,w,h,0,0,w,h);edges[name]=c.toDataURL('image/png');
          }
        }
        for(const f of filters.values())f.source.setAttribute('href',f.edge?edges?.[f.edge]||map:map);
        return true;
      }catch{label('CSS fallback: map failure');for(const r of hosts.values())r.optic.classList.add('is-simulated');return true}
    })();
    await preparation;return !signal?.aborted&&!disposed;
  }
  return {refresh,prepare,destroy(){disposed=true;clearTimeout(timeout);for(const f of disposers)f();for(const [h,r] of hosts){r.optic.remove();delete h.dataset.glassState;delete h.dataset.glassBackend}hosts.clear();svg.remove()}};
}
