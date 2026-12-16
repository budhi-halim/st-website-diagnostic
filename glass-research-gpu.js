import {navigationOffset} from './anchor-navigation.js?v=diagnostic20261216c';
import {reconstructDOM} from './glass-research-raster.js?v=optics20261216b';
const phases=['day','dawn','evening','night'];
const vertex='attribute vec2 a; varying vec2 uv; void main(){uv=vec2((a.x+1.0)*.5,(1.0-a.y)*.5);gl_Position=vec4(a,0.,1.);}';
const fragment="precision mediump float;\nvarying vec2 uv;\nuniform sampler2D sDay,sDawn,sEvening,sNight,sLeaves,sPage,sMap;\nuniform vec4 panel,radius,sceneRect,leafRect,pageRect,weights;\nuniform float strength,leafLight,blur;\nvec2 coord(vec2 p,vec4 rect){return (p-rect.xy)/max(rect.zw,vec2(1.));}\nvec4 over(vec4 dst,vec4 src){return vec4(mix(dst.rgb,src.rgb,src.a),1.);}\nvec3 sampleScene(vec2 p){\n vec2 t=clamp(coord(p,sceneRect),0.,1.);\n vec3 c=texture2D(sDay,t).rgb;\n c=mix(c,texture2D(sDawn,t).rgb,weights.y);\n c=mix(c,texture2D(sEvening,t).rgb,weights.z);\n c=mix(c,texture2D(sNight,t).rgb,weights.w);\n vec4 leaf=texture2D(sLeaves,clamp(coord(p,leafRect),0.,1.));leaf.rgb*=leafLight;\n c=mix(c,leaf.rgb,leaf.a);\n vec2 q=coord(p,pageRect);\n if(q.x>=0.&&q.y>=0.&&q.x<=1.&&q.y<=1.){vec4 content=texture2D(sPage,q);c=mix(c,content.rgb,content.a);}\n return c;\n}\nvoid main(){\n vec2 local=uv*panel.zw;\n float r=uv.y<.5?(uv.x<.5?radius.x:radius.y):(uv.x<.5?radius.w:radius.z);\n vec2 d=abs(local-panel.zw*.5)-panel.zw*.5+vec2(r);\n float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-r;\n float mask=1.-smoothstep(-.75,.75,sd);\n if(mask<=0.)discard;\n vec2 mapUV=clamp((uv+vec2(.1))/1.2,0.,1.);\n vec2 offset=(texture2D(sMap,mapUV).rg-vec2(.5))*strength;\n vec2 p=panel.xy+local+offset;\n vec3 c=sampleScene(p)*.5;\n c+=sampleScene(p+vec2(blur,0.))*.125;\n c+=sampleScene(p-vec2(blur,0.))*.125;\n c+=sampleScene(p+vec2(0.,blur))*.125;\n c+=sampleScene(p-vec2(0.,blur))*.125;\n gl_FragColor=vec4(clamp(c*1.035,0.,1.),mask);\n}";
function compile(gl,type,src){
  const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  return s;
}
function image(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Image unavailable'));im.src=src})}
let rasterPromise;
function loadRaster(){
  if(window.html2canvas)return Promise.resolve(window.html2canvas);
  if(!rasterPromise)rasterPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=new URL('./assets/glass-diagnostic/html2canvas-pro.min.js',import.meta.url).href;
    script.onload=()=>typeof window.html2canvas==='function'?resolve(window.html2canvas):reject(Error('Rasterizer export missing'));
    script.onerror=()=>reject(Error('Rasterizer unavailable'));document.head.append(script);
  });
  return rasterPromise;
}
function prepareClone(main){
  for(const e of main.querySelectorAll('.reveal'))e.classList.add('is-visible');
  for(const e of main.querySelectorAll('[data-navigation-world]')){e.style.transform='none';e.style.willChange='auto'}
}
async function nativeSnapshot(main,w,h,scale,upload){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(typeof canvas.requestPaint!=='function'||typeof ctx?.drawElementImage!=='function')throw Error('HTML-in-Canvas unsupported');
  canvas.setAttribute('content','drawable');canvas.setAttribute('layoutsubtree','');
  canvas.setAttribute('aria-hidden','true');canvas.inert=true;
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  canvas.style.cssText='position:fixed;inset:0 auto auto 0;z-index:18;opacity:.001;pointer-events:none;width:'+w+'px;height:'+h+'px';
  const clone=main.cloneNode(true);clone.setAttribute('drawable','');clone.inert=true;
  clone.style.width=w+'px';clone.style.height=h+'px';clone.style.margin='0';
  clone.setAttribute('data-optics-capture-clone','');
  prepareClone(clone);
  for(const im of clone.querySelectorAll('img')){
    im.loading='eager';im.removeAttribute('data-responsive-selected');im.removeAttribute('data-photo-original');
  }
  canvas.append(clone);document.body.append(canvas);
  try{
    await Promise.race([Promise.all([...clone.querySelectorAll('img')].map(im=>im.decode().catch(()=>{}))),new Promise(resolve=>setTimeout(resolve,2000))]);
    return await new Promise((resolve,reject)=>{
      let done=false;const timer=setTimeout(()=>finish(null,Error('Native capture timeout')),5000);
      function finish(value,error){if(done)return;done=true;clearTimeout(timer);canvas.removeEventListener('paint',paint);error?reject(error):resolve(value)}
      function paint(){
        try{
          if(upload&&typeof canvas.captureElementImage==='function'){
            let elementImage;
            try{
              elementImage=canvas.captureElementImage(clone);
              if(upload(elementImage,canvas.width,canvas.height)){
                finish({width:canvas.width,height:canvas.height,direct:true});return;
              }
            }catch{}finally{elementImage?.close?.()}
          }
          ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawElementImage(clone,0,0,canvas.width,canvas.height);
          finish({width:canvas.width,height:canvas.height,canvas});
        }catch(e){try{canvas.requestPaint()}catch{finish(null,e)}}
      }
      canvas.addEventListener('paint',paint);canvas.requestPaint();
    });
  }finally{canvas.remove();clone.remove()}
}
async function rasterSnapshot(main,w,h,scale){
  const raster=await loadRaster();
  return raster(main,{backgroundColor:null,scale,width:w,height:h,windowWidth:innerWidth,windowHeight:innerHeight,scrollX:0,scrollY:0,logging:false,useCORS:false,allowTaint:false,
    onclone(doc){const target=doc.getElementById('main');if(target){prepareClone(target);target.style.visibility='visible';target.style.opacity='1';target.style.overflow='visible'}doc.documentElement.classList.remove('booting','boot-preparing','boot-revealing');doc.body.classList.add('scene-ready','is-entered');
      const style=doc.createElement('style');style.textContent='*{animation:none!important;transition:none!important}.reveal{opacity:1!important;transform:none!important}';doc.head.append(style);
    }});
}
function cover(img,anchorY=.5){
  const r=img.getBoundingClientRect(),iw=img.naturalWidth||1672,ih=img.naturalHeight||941;
  const scale=Math.max(r.width/iw,r.height/ih),w=iw*scale,h=ih*scale;
  return [r.left+(r.width-w)*.5,r.top+(r.height-h)*anchorY,w,h];
}
function cornerRadius(value,w,h){const n=parseFloat(value)||0;return Math.min(w/2,h/2,value.includes('%')?n*Math.min(w,h)/100:n)}
export function createGpuGlass(mode,map){
  const root=document.documentElement,main=document.getElementById('main'),scene=document.querySelector('.site-scenery');
  const native=mode==='glass-gpu-native',low=mode==='glass-gpu-low';
  const hosts=new Map(),cleanups=[],geometry=new WeakMap();
  let disposed=false,enabled=false,active=false,frame=0,capturePromise=null,captureTimer=0,phaseTimer=0,journey=false,gl,program,canvas,contentTex,mainRect,items=[],lastError='',sourceScale=0,revision=0;
  let locations={},width=0,height=0,outputScale=1,sceneImages=[],foreground,phaseTarget=null;
  function label(value){root.dataset.opticsBackend=value}
  label('GPU initializing');
  function fail(error){
    lastError=String(error?.message||error);active=false;
    label('CSS fallback: '+lastError);
    root.dataset.opticsFailure=lastError;
    if(canvas)canvas.style.display='none';
    for(const [host,record] of hosts){record.optic.classList.add('is-simulated');host.dataset.glassBackend='CSS fallback: '+lastError}
    console.warn('[Glass research] '+lastError);
  }
  function create(host){
    const optic=document.createElement('span');optic.className='glass-optic glass-optic--research is-simulated';optic.setAttribute('aria-hidden','true');
    const pane=document.createElement('span');pane.className='research-pane';optic.append(pane);
    const rim=document.createElement('span');rim.className='research-rim';optic.append(rim);
    host.prepend(optic);host.dataset.glassState='ready';host.dataset.glassBackend=active?'WebGL cached DOM':'CSS pending GPU';
    hosts.set(host,{optic,pane});if(active)optic.classList.remove('is-simulated');
  }
  function refresh(value=true){
    if(disposed)return false;enabled=value;let changed=false;
    for(const [h,r] of hosts)if(!enabled||!h.isConnected){r.optic.remove();delete h.dataset.glassState;delete h.dataset.glassBackend;hosts.delete(h);changed=true}
    if(enabled)for(const h of document.querySelectorAll('[data-glass-host]'))if(!hosts.has(h)){create(h);changed=true}
    if(canvas)canvas.style.display=enabled&&active?'block':'none';
    schedule();return changed;
  }
  function bind(unit,name,source){
    const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    if(source)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.uniform1i(locations[name],unit);
    return tex;
  }
  function init(){
    canvas=document.createElement('canvas');canvas.className='glass-research-gpu';canvas.setAttribute('aria-hidden','true');
    canvas.style.display='none';document.body.append(canvas);
    gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
    if(!gl)throw Error('WebGL unavailable');
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fail(Error('WebGL context lost'))});
    program=gl.createProgram();gl.attachShader(program,compile(gl,gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const attr=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0);
    for(const name of ['sDay','sDawn','sEvening','sNight','sLeaves','sPage','sMap','panel','radius','sceneRect','leafRect','pageRect','weights','strength','leafLight','sceneShift','blur'])locations[name]=gl.getUniformLocation(program,name);
    gl.clearColor(0,0,0,0);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  }
  function measurePage(){
    const r=main.getBoundingClientRect();
    mainRect={left:r.left,top:r.top+window.scrollY,width:r.width,height:r.height};
    items=[];
    const layer=main.querySelector('[data-navigation-world]');
    function measure(e){
      if(e.matches('.section-shell:not(.reveal),.product-grid,.activity-grid,.quality-grid')){for(const child of e.children)measure(child);return}
      const r=e.getBoundingClientRect();if(r.width&&r.height)items.push({e,top:r.top+window.scrollY-navigationOffset(e),bottom:r.bottom+window.scrollY-navigationOffset(e),left:r.left,right:r.right});
    }
    for(const section of layer?.children||[])for(const el of section.children)measure(el);
  }
  async function capture(){
    const rev=++revision;
    const rect=main.getBoundingClientRect(),w=Math.ceil(rect.width),h=Math.ceil(rect.height);
    if(!w||!h)throw Error('Page geometry unavailable');
    const max=Math.min(8192,gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const scale=Math.min(low?.42:.85,(max-2)/w,(max-2)/h,Math.sqrt((low?2.5e6:7e6)/(w*h)));
    let captureMethod='DOM raster';
    const uploadNative=(elementImage,tw,th)=>{
      if(disposed||rev!==revision||typeof gl.texElementSubImage2D!=='function')return false;
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,contentTex);
      gl.getError();
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,tw,th,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texElementSubImage2D(gl.TEXTURE_2D,0,0,0,elementImage,{width:tw,height:th});
      return gl.getError()===gl.NO_ERROR;
    };
    let result=null,snapshot=null;
    if(native){result=await nativeSnapshot(main,w,h,scale,uploadNative);snapshot=result?.canvas}
    else{try{snapshot=await rasterSnapshot(main,w,h,scale)}catch(e){console.warn('[Glass research] raster capture failed; reconstructing DOM',e)}}
    if(!native&&!snapshot){snapshot=await reconstructDOM(main,w,h,scale);captureMethod='DOM reconstruction'}
    if(disposed||rev!==revision)return false;
    let tw=result?.width||snapshot?.width,th=result?.height||snapshot?.height;
    if(!tw||!th||tw>max||th>max)throw Error('Snapshot exceeds texture bounds');
    if(!result?.direct){
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,contentTex);
      gl.getError();
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,snapshot);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Page texture upload failed');
    }
    if(native)captureMethod=result?.direct?'HTML-in-Canvas direct':'HTML-in-Canvas 2D';
    const fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,contentTex,0);
    let alpha=false;
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE){
      const samples=new Uint8Array(th*4);
      for(const x of [Math.floor(tw/2),Math.floor(tw/4),Math.floor(tw*3/4)]){
        gl.readPixels(x,0,1,th,gl.RGBA,gl.UNSIGNED_BYTE,samples);
        if(samples.some((v,i)=>i%4===3&&v>16)){alpha=true;break}
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);
    if(!alpha&&!native&&captureMethod!=='DOM reconstruction'){
      if(snapshot)snapshot.width=snapshot.height=1;
      snapshot=await reconstructDOM(main,w,h,scale);captureMethod='DOM reconstruction';tw=snapshot.width;th=snapshot.height;
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,contentTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,snapshot);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Reconstructed texture upload failed');
      const probe=snapshot.getContext('2d').getImageData(Math.floor(tw/2),0,1,th).data;
      alpha=probe.some((v,i)=>i%4===3&&v>16);
    }
    if(!alpha)throw Error('Page texture was blank');
    sourceScale=scale;
    root.dataset.opticsCapture=tw+'x'+th;
    root.dataset.opticsCaptureMethod=captureMethod;
    if(snapshot)snapshot.width=snapshot.height=1;
    measurePage();return true;
  }
  async function setup(){
    try{
      init();
      if(native){const c=document.createElement('canvas');if(typeof c.requestPaint!=='function'||typeof c.getContext('2d')?.drawElementImage!=='function')throw Error('Native DOM API unavailable')}
      sceneImages=phases.map(p=>scene.querySelector('[data-phase-plate="'+p+'"] img'));
      foreground=scene.querySelector('.world-understory img');
      const [mapImage,...imgs]=await Promise.all([image(map),...sceneImages.map(e=>image(e.currentSrc||e.src)),image(foreground.currentSrc||foreground.src)]);
      for(let i=0;i<4;i++)bind(i,['sDay','sDawn','sEvening','sNight'][i],imgs[i]);
      bind(4,'sLeaves',imgs[4]);contentTex=bind(5,'sPage',null);bind(6,'sMap',mapImage);
      if(!await capture())throw Error('Capture canceled');
      if(disposed)return;
      active=true;canvas.style.display=enabled?'block':'none';
      for(const [h,r] of hosts){r.optic.classList.remove('is-simulated');h.dataset.glassBackend='WebGL cached DOM'}
      label(native?(root.dataset.opticsCaptureMethod.endsWith('direct')?'WEBGL native direct':'WEBGL native 2D'):root.dataset.opticsCaptureMethod==='DOM reconstruction'?(low?'WEBGL low-res rebuilt':'WEBGL rebuilt DOM'):low?'WEBGL low-res DOM':'WEBGL raster DOM');delete root.dataset.opticsFailure;
      draw();
    }catch(error){fail(error)}
  }
  function prepare({signal}={}){
    if(signal?.aborted||disposed)return Promise.resolve(false);
    if(!capturePromise){
      capturePromise=new Promise(resolve=>{
        const begin=()=>{setTimeout(()=>{if(disposed){resolve();return}setup().then(resolve,resolve)},80)};
        if(document.querySelector('.scene-loader')?.dataset.loaderHidden==='true'||!document.documentElement.classList.contains('booting'))begin();
        else document.addEventListener('st:scene-visible',begin,{once:true});
      });
    }
    return Promise.resolve(true);
  }
  function resizeOutput(){
    const w=innerWidth,h=innerHeight,scale=Math.min(devicePixelRatio||1,low?.75:1.25);
    if(width===w&&height===h&&outputScale===scale)return;
    width=w;height=h;outputScale=scale;
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
  }
  function uniform4(name,values){gl.uniform4f(locations[name],...values)}
  function schedule(){if(!disposed&&active&&enabled&&!document.hidden&&!frame)frame=requestAnimationFrame(draw)}
  function draw(){
    if(frame)cancelAnimationFrame(frame);frame=0;
    if(!active||!enabled||disposed||document.hidden||!mainRect)return;
    try{
      resizeOutput();gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
      const computed=getComputedStyle(root),weights=phases.map(p=>parseFloat(computed.getPropertyValue('--'+p+'-weight'))||0);
      uniform4('weights',weights);uniform4('sceneRect',cover(sceneImages[0],.52));uniform4('leafRect',cover(foreground,.5));
      gl.uniform1f(locations.leafLight,parseFloat(computed.getPropertyValue('--leaf-light'))||1);
      gl.uniform1f(locations.blur,low?.8:1.25);
      const scroll=window.scrollY;
      for(const [host,r] of hosts){
        const rect=r.optic.getBoundingClientRect();
        if(rect.width<=0||rect.height<=0||rect.bottom<=0||rect.top>=height)continue;
        const x=Math.round(rect.left*outputScale),y=Math.round((height-rect.bottom)*outputScale),w=Math.max(1,Math.round(rect.width*outputScale)),h=Math.max(1,Math.round(rect.height*outputScale));
        const key=rect.width+'/'+rect.height;let radii=geometry.get(host);
        if(!radii||radii.key!==key){const c=getComputedStyle(host);radii={key,values:['borderTopLeftRadius','borderTopRightRadius','borderBottomRightRadius','borderBottomLeftRadius'].map(k=>cornerRadius(c[k],rect.width,rect.height))};geometry.set(host,radii)}
        let shift=0;
        if(journey){
          const cy=(rect.top+rect.bottom)/2+scroll,cx=(rect.left+rect.right)/2;
          let best=Infinity;
          for(const item of items){
            const offset=navigationOffset(item.e),t=item.top+offset,b=item.bottom+offset;
            const distance=Math.max(t-cy,cy-b,0)+.1*Math.max(item.left-cx,cx-item.right,0);
            if(distance<best){best=distance;shift=offset}
          }
        }
        gl.viewport(x,y,w,h);
        uniform4('panel',[rect.left,rect.top,rect.width,rect.height]);uniform4('radius',radii.values);
        uniform4('pageRect',[mainRect.left,mainRect.top-scroll+shift,mainRect.width,mainRect.height]);
        gl.uniform1f(locations.strength,['language','menu'].includes(host.dataset.glassHost)?96:140);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
      root.dataset.opticsDrawn='true';
      root.dataset.opticsSourceScale=sourceScale.toFixed(3);
      if(phaseTarget&&weights.some((w,i)=>Math.abs(w-phaseTarget[i])>.003)){
        clearTimeout(phaseTimer);phaseTimer=setTimeout(schedule,100);
      }else phaseTarget=null;
    }catch(error){fail(error)}
  }
  function recapture(){
    clearTimeout(captureTimer);
    if(active)captureTimer=setTimeout(async()=>{
      if(disposed||journey)return recapture();
      try{await capture();schedule()}catch(e){console.warn('[Glass research] cached texture refresh failed',e)}
    },900);
  }
  function on(el,event,fn){el?.addEventListener(event,fn,{passive:true});cleanups.push(()=>el?.removeEventListener(event,fn))}
  on(window,'scroll',schedule);on(window,'pointermove',schedule);
  on(window,'resize',()=>{schedule();recapture()});on(window.visualViewport,'resize',schedule);
  on(document,'st:anchor-start',()=>{journey=true;schedule()});on(document,'st:anchor-progress',schedule);
  on(document,'st:anchor-end',()=>{journey=false;schedule()});
  on(document,'st:time',e=>{phaseTarget=phases.map(p=>Number(e.detail?.weights?.[p])||0);schedule()});
  on(document,'st:scene-visible',schedule);
  on(document,'visibilitychange',schedule);
  on(document,'click',e=>{if(e.target.closest?.('.product-filters'))recapture();else if(e.target.closest?.('[data-glass-host]'))schedule()});
  on(document,'transitionend',e=>{if(e.target.closest?.('[data-glass-host]'))schedule()});
  const ro=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
  // Observe only actual interface geometry, not the capture clone.
  for(const host of document.querySelectorAll('[data-glass-host]'))ro?.observe(host);
  return {refresh,prepare,destroy(){disposed=true;active=false;revision++;cancelAnimationFrame(frame);clearTimeout(captureTimer);clearTimeout(phaseTimer);ro?.disconnect();for(const f of cleanups)f();for(const [h,r] of hosts){r.optic.remove();delete h.dataset.glassState;delete h.dataset.glassBackend}hosts.clear();canvas?.remove();gl?.getExtension('WEBGL_lose_context')?.loseContext()}};
}
