// Diagnostic fallback: rasterize real visible DOM geometry, images, text and
// cached material textures. This is a reconstruction, not a browser screenshot.
const textures=['wood','bamboo','stone','linen','paper'];
const load=src=>new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>resolve(null);im.src=src});
const invisible=c=>!c||c==='transparent'||c==='rgba(0, 0, 0, 0)'||c==='rgb(0 0 0 / 0)';
function radius(value,w,h){const n=parseFloat(value)||0;return Math.min(w/2,h/2,value.includes('%')?n*Math.min(w,h)/100:n)}
function round(ctx,r,c){
  ctx.beginPath();const radii=['borderTopLeftRadius','borderTopRightRadius','borderBottomRightRadius','borderBottomLeftRadius'].map(k=>radius(c[k]||'0',r.w,r.h));
  if(ctx.roundRect)ctx.roundRect(r.x,r.y,r.w,r.h,radii);else ctx.rect(r.x,r.y,r.w,r.h);
}
function fit(ctx,img,r,mode,position='50% 50%'){
  if(!img?.naturalWidth||!img.naturalHeight||r.w<=0||r.h<=0)return;
  const iw=img.naturalWidth,ih=img.naturalHeight;
  if(mode==='fill'){ctx.drawImage(img,r.x,r.y,r.w,r.h);return}
  const scale=mode==='contain'?Math.min(r.w/iw,r.h/ih):Math.max(r.w/iw,r.h/ih),w=iw*scale,h=ih*scale;
  const parts=position.split(' '),p=(v)=>v?.endsWith('%')?parseFloat(v)/100:v==='left'||v==='top'?0:v==='right'||v==='bottom'?1:.5;
  ctx.drawImage(img,r.x+(r.w-w)*p(parts[0]),r.y+(r.h-h)*p(parts[1]),w,h);
}
export async function reconstructDOM(main,w,h,scale){
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  const ctx=canvas.getContext('2d',{alpha:true});ctx.scale(scale,scale);
  const materialImages=Object.fromEntries(await Promise.all(textures.map(async key=>[key,await load(new URL('./assets/materials/'+key+'.webp',import.meta.url).href)])));
  const images=[...main.querySelectorAll('img')];await Promise.race([Promise.all(images.map(i=>i.decode().catch(()=>{}))),new Promise(resolve=>setTimeout(resolve,2000))]);
  const origin=main.getBoundingClientRect();
  const styleCache=new WeakMap(),shiftCache=new WeakMap();
  function style(e){let c=styleCache.get(e);if(!c){c=getComputedStyle(e);styleCache.set(e,c)}return c}
  function revealShift(e){
    if(!e||e===main)return 0;
    if(shiftCache.has(e))return shiftCache.get(e);
    let shift=revealShift(e.parentElement);
    if(e.matches('.reveal:not(.is-visible)')){
      const transform=style(e).transform;
      if(transform&&transform!=='none'){try{shift+=new DOMMatrix(transform).m42}catch{}}
    }
    shiftCache.set(e,shift);return shift;
  }
  function rect(e){const r=e.getBoundingClientRect();return {x:r.left-origin.left,y:r.top-origin.top-revealShift(e),w:r.width,h:r.height}}
  function background(el,c,r){
    if(!invisible(c.backgroundColor)){
      ctx.save();round(ctx,r,c);ctx.fillStyle=c.backgroundColor;ctx.fill();ctx.restore();
    }
    if(el.localName==='ft-surface'){
      const im=materialImages[el.dataset.effect];
      if(im){ctx.save();round(ctx,r,c);ctx.clip();ctx.globalAlpha=.92;fit(ctx,im,r,'cover');ctx.restore()}
    }
    const border=parseFloat(c.borderTopWidth)||0;
    if(border>0&&!invisible(c.borderTopColor)&&c.borderTopStyle!=='none'){
      ctx.save();round(ctx,r,c);ctx.strokeStyle=c.borderTopColor;ctx.lineWidth=border;ctx.stroke();ctx.restore();
    }
  }
  const range=document.createRange();
  function textNode(t,el,c){
    if(!t.textContent.trim()||invisible(c.color)||c.fontSize==='0px')return;
    const value=t.textContent,shift=revealShift(el);
    ctx.save();ctx.fillStyle=c.color;ctx.font=[c.fontStyle,c.fontWeight,c.fontSize,c.fontFamily].join(' ');
    ctx.textBaseline='top';if('letterSpacing' in ctx)ctx.letterSpacing=c.letterSpacing==='normal'?'0px':c.letterSpacing;
    for(const word of value.matchAll(/\S+/gu)){
      try{range.setStart(t,word.index);range.setEnd(t,word.index+word[0].length)}catch{continue}
      const r=range.getBoundingClientRect();if(!r.width||!r.height)continue;
      ctx.fillText(word[0],r.left-origin.left,r.top-origin.top-shift,r.width+1);
    }
    ctx.restore();
  }
  function paint(el){
    const c=style(el);
    if(c.display==='none'||c.visibility==='hidden'||el.hidden||['script','style','template'].includes(el.localName))return;
    const r=rect(el);if(r.w>0&&r.h>0)background(el,c,r);
    if(el.localName==='img'){
      if(!el.naturalWidth||!r.w||!r.h)return;
      ctx.save();round(ctx,r,c);ctx.clip();
      const p=el.closest('.scene-branch');
      if(p){const f=style(p).filter;if(f&&f!=='none')ctx.filter=f}
      fit(ctx,el,r,c.objectFit,c.objectPosition);ctx.restore();return;
    }
    const nodes=[...el.childNodes];
    nodes.sort((a,b)=>{
      const za=a.nodeType===1&&style(a).position!=='static'?parseInt(style(a).zIndex)||0:0;
      const zb=b.nodeType===1&&style(b).position!=='static'?parseInt(style(b).zIndex)||0:0;
      return za-zb;
    });
    for(const n of nodes){if(n.nodeType===3)textNode(n,el,c);else if(n.nodeType===1)paint(n)}
  }
  paint(main);
  return canvas;
}
