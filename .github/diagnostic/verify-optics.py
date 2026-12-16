from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops,ImageStat
from io import BytesIO
import shutil,json,concurrent.futures
base='http://127.0.0.1:8765'
modes=['glass-original','glass-css','glass-real-shared','glass-real-tight','glass-real-fused','glass-real-single','glass-real-mini','glass-real-edge','glass-real-budget','glass-real-motion','glass-gpu-native','glass-gpu-snapshot','glass-gpu-low']
def run(mobile):
    with sync_playwright() as pw:
        chrome=shutil.which('google-chrome') or shutil.which('chromium')
        browser=pw.chromium.launch(executable_path=chrome,headless=True,args=['--no-sandbox','--ignore-certificate-errors','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        context=browser.new_context(viewport={'width':393,'height':850} if mobile else {'width':1440,'height':900},device_scale_factor=3 if mobile else 1.5,is_mobile=mobile,has_touch=mobile,ignore_https_errors=True)
        device='mobile' if mobile else 'desktop'
        print(device,'chrome',browser.version,flush=True)
        p=context.new_page()
        for selector in ['', '/selector.html']:
            p.goto(base+selector)
            assert p.locator('a[data-mode]').count()==56
            assert p.locator('a[data-mode^="glass-real-"],a[data-mode^="glass-gpu-"]').count()==22
        p.close()
        heights=[]
        for mode in (['glass-gpu-native','glass-gpu-low'] if mobile else ['glass-gpu-native','glass-gpu-snapshot','glass-gpu-low']):
            p=context.new_page()
            errors=[];warnings=[]
            p.on('pageerror',lambda e: errors.append(str(e)))
            p.on('console',lambda msg: warnings.append(msg.text) if msg.type in ('warning','error') and 'Glass research' in msg.text else None)
            fps='&fps=1' if mode=='glass-gpu-low' else ''
            p.goto(base+'/'+('id' if mobile else 'en')+'/landscape/?time=day&diag='+mode+fps,wait_until='domcontentloaded',timeout=30000)
            p.wait_for_function("document.body.dataset.ready==='true' && document.querySelectorAll('img[data-responsive-selected]').length>=20",timeout=30000)
            p.wait_for_function("document.querySelector('.scene-loader').dataset.loaderHidden==='true'",timeout=60000)
            p.wait_for_function("document.documentElement.dataset.opticsBackend && document.documentElement.dataset.opticsBackend!=='GPU initializing'",timeout=45000)
            p.wait_for_function("!document.querySelector('[data-optics-capture-clone]')",timeout=12000)
            state=p.evaluate("""()=>({diag:ST_DIAGNOSTIC,backend:document.documentElement.dataset.opticsBackend,drawn:document.documentElement.dataset.opticsDrawn,capture:document.documentElement.dataset.opticsCapture,failure:document.documentElement.dataset.opticsFailure,live:document.querySelectorAll('ft-glass').length,research:document.querySelectorAll('.glass-optic--research').length,panes:[...document.querySelectorAll('.research-pane,.research-strip')].map(e=>getComputedStyle(e).backdropFilter),filters:[...document.querySelectorAll('filter[id^="st-optic-"]')].map(e=>({id:e.id,region:e.getAttribute('width'),ops:[...e.children].map(c=>c.localName)})),sun:!!document.querySelector('.forest-sunbeams'),photos:[...document.querySelectorAll('img[data-responsive-selected]')].every(e=>e.complete&&e.naturalWidth>0),height:document.documentElement.scrollHeight,fps:!!document.querySelector('#diagnostic-fps'),nativeAPI:typeof HTMLCanvasElement.prototype.requestPaint==='function'&&typeof CanvasRenderingContext2D.prototype.drawElementImage==='function'})""")
            print(device,mode,'state',json.dumps(state,ensure_ascii=False),warnings,flush=True)
            assert state['diag']['photo']=='adaptive' and not state['sun'] and state['photos'],state
            assert not any(state['diag'][k] for k in ('noDepth','noFoliage','noFoliageFilter','nativeNavigation'))
            assert state['fps']==bool(fps)
            if mode.startswith('glass-real-'):
                assert state['research']==5 and state['live']==0 and state['filters']
                assert any('url(' in x for x in state['panes'])
                if mode=='glass-real-fused':assert all('feGaussianBlur' in x['ops'] and 'feComponentTransfer' in x['ops'] for x in state['filters'])
                if mode=='glass-real-edge':assert len(state['panes'])==25
                if mode=='glass-real-motion':
                    p.evaluate('window.scrollBy(0,600)')
                    p.wait_for_function("document.documentElement.dataset.opticsBackend==='MOTION: CSS simulated'")
                    p.wait_for_function("document.documentElement.dataset.opticsBackend==='MOTION: native SVG'",timeout=5000)
                # Prove at least one visible native lens has a live visual contribution.
                if mode in ('glass-real-shared','glass-real-tight','glass-real-fused','glass-real-single','glass-real-mini','glass-real-edge'):
                    host=p.locator('[data-glass-host='+('time' if mobile else 'navigation')+']')
                    host.hover() if not mobile else None
                    p.wait_for_timeout(300)
                    box=host.bounding_box()
                    before=Image.open(BytesIO(host.screenshot())).convert('RGB')
                    p.evaluate("""()=>{for(const e of document.querySelectorAll('.research-pane,.research-strip'))e.style.setProperty('backdrop-filter','none','important')}""")
                    p.wait_for_timeout(150)
                    after=Image.open(BytesIO(host.screenshot())).convert('RGB')
                    delta=ImageStat.Stat(ImageChops.difference(before,after)).mean
                    print(device,mode,'optical screenshot delta',delta,flush=True)
                    assert max(delta)>.05,delta
            if mode.startswith('glass-gpu-'):
                assert state['research']==5 and state['live']==0
                assert all(x=='none' for x in state['panes'])
                if state['backend'].startswith('WEBGL'):
                    assert state['drawn']=='true' and state['capture']
                    p.evaluate('window.scrollTo(0,800)')
                    p.wait_for_timeout(300)
                    assert p.evaluate("document.documentElement.dataset.opticsBackend.startsWith('WEBGL')")
                    # Compare shader contribution with the canvas hidden, not FPS.
                    host=p.locator('[data-glass-host='+('time' if mobile else 'navigation')+']')
                    box=host.bounding_box()
                    before=Image.open(BytesIO(p.screenshot(clip=box))).convert('RGB')
                    p.evaluate("document.querySelector('.glass-research-gpu').style.display='none'")
                    after=Image.open(BytesIO(host.screenshot())).convert('RGB')
                    delta=ImageStat.Stat(ImageChops.difference(before,after)).mean
                    print(device,mode,'shader screenshot delta',delta,flush=True)
                    assert max(delta)>.05,delta
                else:
                    assert state['backend'].startswith('CSS fallback:') and state['failure']
                    if mode!='glass-gpu-native':raise AssertionError((mode,state,warnings))
            heights.append(state['height'])
            assert not errors,errors
            print(device,mode,'pass',json.dumps({k:v for k,v in state.items() if k not in ('diag','panes','filters')},ensure_ascii=False),warnings,flush=True)
            p.close()
        assert len(set(heights))==1,heights
        browser.close()
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    jobs=[pool.submit(run,False),pool.submit(run,True)]
    for j in jobs:j.result()
