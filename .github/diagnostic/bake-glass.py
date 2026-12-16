from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np
import math
out=Path('assets/glass-diagnostic')
out.mkdir(exist_ok=True)
def rim(name, w,h,radii):
    # Three samples per CSS pixel, analytic rounded-rectangle signed distance.
    # Top-left, top-right, bottom-right, bottom-left radius order.
    scale=3
    y,x=np.mgrid[0:h*scale,0:w*scale].astype('float32')
    x=(x+.5)/scale-w/2
    y=(y+.5)/scale-h/2
    r=np.where(y<0,np.where(x<0,radii[0],radii[1]),np.where(x<0,radii[3],radii[2]))
    qx=np.abs(x)-w/2+r
    qy=np.abs(y)-h/2+r
    dist=np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
    d=-dist
    dy,dx=np.gradient(dist,1/scale)
    light=np.clip((-dx*.55-dy*.83)*.5+.5,0,1)
    coverage=np.clip(d*scale+.5,0,1)
    def g(mu,sigma):return np.exp(-.5*((d-mu)/sigma)**2)
    a=np.zeros_like(d)
    premul=np.zeros((*d.shape,3),dtype='float32')
    def layer(color,alpha):
        nonlocal a,premul
        alpha=np.clip(alpha*coverage,0,1)
        premul=premul*(1-alpha[...,None])+np.asarray(color,dtype='float32')*alpha[...,None]
        a=a*(1-alpha)+alpha
    # A softly translucent bevel, a darker inner edge, a refracted pale green
    # band, and sharply defined specular highlights. No input backdrop needed.
    layer([195,233,218],.28*g(2.6,2.4))
    layer([31,80,63],(.12+.46*(1-light))*g(4.4,1.35))
    layer([230,255,243],(.12+.60*light)*g(2.25,.78))
    layer([148,213,181],(.13+.18*(1-light))*g(5.9,1.05))
    layer([255,255,255],(.48+.48*light)*g(.65,.48))
    layer([255,255,249],(.07+.28*light)*g(7.5,1.35))
    rgb=np.divide(premul,a[...,None],out=np.zeros_like(premul),where=a[...,None]>1e-6)
    rgba=np.concatenate([np.clip(rgb,0,255),a[...,None]*255],axis=-1).round().astype('uint8')
    im=Image.fromarray(rgba,'RGBA')
    im.save(out/f'rim-{name}.png',optimize=True)
    print('rim',name,im.size,(out/f'rim-{name}.png').stat().st_size,flush=True)
rim('nav',128,52,[5,28,5,28])
rim('time',120,44,[5,22,5,22])
rim('rail',44,128,[24,5,24,5])
rim('small',44,44,[22,22,5,22])
def scene(phase,source):
    with Image.open(source) as src:
        im=src.convert('RGB')
        w,h=im.size
        assert (w,h)==(1672,941)
        # Subtle, smoothly varying offline displacement. This is a stylized
        # landscape optic, not the live SVG distortion map.
        def sample(x,y):
            u=x/w;v=y/h
            edge=math.sin(math.pi*u)*math.sin(math.pi*v)
            return (x+10*edge*math.sin(2*math.pi*v+.4),
                    y+6*edge*math.sin(2*math.pi*u+.8))
        mesh=[]
        for y in range(0,h,32):
            for x in range(0,w,32):
                x2=min(w,x+32);y2=min(h,y+32)
                quad=tuple(q for pos in [(x,y),(x,y2),(x2,y2),(x2,y)] for q in sample(*pos))
                mesh.append(((x,y,x2,y2),quad))
        result=im.transform(im.size,Image.Transform.MESH,mesh,resample=Image.Resampling.BICUBIC)
        result=result.filter(ImageFilter.GaussianBlur(2.1))
        kwargs={'quality':87,'method':5}
        if src.info.get('icc_profile'):kwargs['icc_profile']=src.info['icc_profile']
        result.save(out/f'scene-{phase}.webp',**kwargs)
        print('scene',phase,result.size,(out/f'scene-{phase}.webp').stat().st_size,flush=True)
for phase,filename in [('day','valley-day-clear-1672.webp'),('dawn','valley-dawn-1672.webp'),('evening','valley-evening-1672.webp'),('night','valley-night-1672.webp')]:
    scene(phase,Path('assets/art')/filename)
assert len(list(out.iterdir()))==8
