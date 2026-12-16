from pathlib import Path
from PIL import Image
import json,re,math
root=Path('.')
directory=root/'assets/photos/responsive'
directory.mkdir(exist_ok=True)
manifest={}
originals=sorted((root/'assets/photos').glob('*.webp'))
assert len(originals)==22
for p in originals:
    with Image.open(p) as im:
        w,h=im.size
        icc=im.info.get('icc_profile')
        variants=[]
        size=min(320,w)
        while size<w:
            # Avoid an almost identical penultimate file.
            if size > .90*w: break
            height=round(h*size/w)
            out=directory/f'{p.stem}-{size}w.webp'
            kw=dict(quality=90,method=5)
            if icc: kw['icc_profile']=icc
            im.resize((size,height),Image.Resampling.LANCZOS).save(out,**kw)
            variants.append({'src':out.as_posix(),'width':size,'height':height})
            size=round(size*1.3)
        variants.append({'src':p.as_posix(),'width':w,'height':h})
        manifest[p.as_posix()]={'src':p.as_posix(),'width':w,'height':h,'responsive':variants}
print('Generated',sum(len(p['responsive'])-1 for p in manifest.values()),'responsive previews')
print('Preview bytes',sum(p.stat().st_size for p in directory.glob('*.webp')))
def replace_once(s,old,new):
    assert s.count(old)==1, (old[:120],s.count(old))
    return s.replace(old,new,1)
for lang in ('en','id'):
    p=root/lang/'landscape/index.html'
    s=p.read_text()
    def html_img(m):
        tag=m.group()
        path=re.search(r'src="../../(assets/photos/[^"]+)"',tag).group(1)
        data=manifest[path]
        variants=data['responsive']
        before=s[max(0,m.start()-280):m.start()]
        if 'chips-photo product-image-button' in before:
            slot='(max-width: 700px) 90vw, 45vw'
        elif 'class="product-image-button"' in before:
            # Portrait crops need their height accounted for, desktop uses 3 columns.
            slot='(max-width: 700px) 45vw, (max-width: 1050px) 44vw, 30vw'
        elif 'tempe-chips-1536' in path:
            slot='(max-width: 700px) 38vw, 24vw'
        else:
            slot='(max-width: 700px) 90vw, 45vw'
        fallback=next((v for v in variants if v['width']>=640),variants[-1])
        srcset=', '.join('../../'+v['src']+' '+str(v['width'])+'w' for v in variants)
        return tag.replace('src="../../'+path+'"',f'src="../../{fallback["src"]}" data-photo-original="{path}" srcset="{srcset}" sizes="{slot}"',1)
    s,n=re.subn(r'<img\b[^>]*\bsrc="../../assets/photos/[^"]+"[^>]*>',html_img,s)
    assert n==22,(lang,n)
    start='<script id="site-content" type="application/json">'
    m=re.search(re.escape(start)+r'([\s\S]*?)</script>',s)
    data=json.loads(m.group(1))
    for k,v in data['photoManifest'].items():
        v.update(manifest[v['src']])
    s=s[:m.start(1)]+json.dumps(data,ensure_ascii=False,separators=(',',':'))+s[m.end(1):]
    s=replace_once(s,'stars-app.js?v=spotlight20261216','stars-app.js?v=adaptive20261216')
    p.write_text(s)
p=root/'collections.js'
s=p.read_text()
s='import {configureResponsivePhoto} from "./adaptive-images.js?v=adaptive20261216";\n'+s
s=replace_once(s,"img.removeAttribute('src');\n    img.hidden = true;","configureResponsivePhoto(img, null);\n    img.hidden = true;")
s=replace_once(s,"  const url = new URL(image.src, import.meta.url).href;\n  if (img.src !== url) img.src = url;","  configureResponsivePhoto(img, image);")
s=replace_once(s,"    for (const item of [...activities, ...products]) {","    const byPath = new Map(Object.values(photos).map(photo => [photo.src, photo]));\n    for (const item of [...activities, ...products]) {")
s=replace_once(s,"photos[item.photoSlug] = {src: item.photo};","photos[item.photoSlug] = byPath.get(item.photo) || {src: item.photo};")
p.write_text(s)
p=root/'app.js'
s=p.read_text()
s='import {installAdaptivePhotos} from "./adaptive-images.js?v=adaptive20261216";\n'+s
s=replace_once(s,'./collections.js?v=5e057524d2df','./collections.js?v=adaptive20261216')
s=replace_once(s,'./experience.js?v=dffda6746dfe','./experience.js?v=adaptive20261216')
s=replace_once(s,'lists.mount(A,l,x);','lists.mount(A,l,x);const adaptivePhotos=installAdaptivePhotos(A);')
s=replace_once(s,'Y.push(()=>V.destroy());','Y.push(()=>V.destroy(),()=>adaptivePhotos.destroy());')
p.write_text(s)
p=root/'experience.js'
s=p.read_text()
# Adaptive photos already have a single chosen URL before this inventory is built.
# Do not prewarm full originals or the rest of the resolution ladder.
start=s.index('try{const e=JSON.parse(document.getElementById("site-content")')
end=s.index('const _=e=>',start)
s=s[:start]+s[end:]
p.write_text(s)
for name in ('sky-entry.js','stars-app.js'):
    p=root/name
    s=p.read_text()
    p.write_text(replace_once(s,'spotlight20261216','adaptive20261216'))
print('Image-only integration complete')
