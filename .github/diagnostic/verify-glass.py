from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import shutil,json,concurrent.futures
base='http://127.0.0.1:8765'
modes=['glass-original','glass-css','glass-baked','glass-scenic','glass-reference']
def run(mobile):
    with sync_playwright() as pw:
        chrome=shutil.which('google-chrome') or shutil.which('chromium')
        browser=pw.chromium.launch(executable_path=chrome,headless=True,args=['--no-sandbox','--ignore-certificate-errors'])
        context=browser.new_context(viewport={'width':393,'height':850} if mobile else {'width':1440,'height':900},device_scale_factor=3 if mobile else 1.5,is_mobile=mobile,has_touch=mobile,ignore_https_errors=True)
        device='mobile' if mobile else 'desktop'
        p=context.new_page()
        for selector in ['', '/selector.html']:
            p.goto(base+selector)
            assert p.locator('a[data-mode]').count()==34
            assert p.locator('a[data-mode^="glass-"]').count()==10
        p.close()
        heights=[]
        for mode in modes:
            p=context.new_page()
            errors=[];requests=[];bad=[]
            p.on('pageerror',lambda e: errors.append(str(e)))
            p.on('request',lambda r: requests.append(urlparse(r.url).path))
            p.on('response',lambda r: bad.append(r.url) if '/assets/glass-diagnostic/' in r.url and r.status>=400 else None)
            phase='night' if mobile and mode=='glass-scenic' else 'day'
            lang='id' if mobile else 'en'
            fps='&fps=1' if mobile and mode in ('glass-css','glass-scenic') else ''
            p.goto(base+'/'+lang+'/landscape/?time='+phase+'&diag='+mode+fps,wait_until='domcontentloaded',timeout=30000)
            p.wait_for_function("document.body.dataset.ready==='true' && document.querySelectorAll('img[data-responsive-selected]').length>=20",timeout=30000)
            p.wait_for_function("!document.documentElement.classList.contains('booting')",timeout=45000)
            s=p.evaluate("""()=>({diag:ST_DIAGNOSTIC,phase:document.documentElement.dataset.phase,glass:[...document.querySelectorAll('ft-glass')].map(e=>e.parentElement.dataset.glassBackend),replacement:[...document.querySelectorAll('.glass-optic--simulated')].map(e=>({host:e.parentElement.dataset.glassHost,rect:e.getBoundingClientRect().toJSON(),backend:e.parentElement.dataset.glassBackend,filter:getComputedStyle(e).backdropFilter,rim:getComputedStyle(e.querySelector('.diag-glass-rim')).borderImageSource,shadow:getComputedStyle(e.querySelector('.diag-glass-rim')).boxShadow,geometry:e.dataset.sceneGeometry,scene:e.querySelectorAll('.diag-glass-scene>span').length})),sun:!!document.querySelector('.forest-sunbeams'),branches:[...document.querySelectorAll('.scene-branch')].filter(e=>getComputedStyle(e).visibility!=='hidden').length,photos:[...document.querySelectorAll('img[data-responsive-selected]')].every(e=>e.complete&&e.naturalWidth>0),height:document.documentElement.scrollHeight,fps:!!document.querySelector('#diagnostic-fps')})""")
            assert s['diag']['mode']==mode and s['diag']['photo']=='adaptive' and not s['sun'] and s['photos'] and s['branches']>0
            assert not any(s['diag'][k] for k in ('noDepth','noFoliage','noFoliageFilter','nativeNavigation'))
            assert s['fps']==bool(fps)
            assert bool(fps)==any('diagnostic-fps.js' in r for r in requests)
            if mode=='glass-original':
                assert s['glass'] and any(x=='SVG backdrop' for x in s['glass']) and not s['replacement']
            elif mode=='glass-reference':assert not s['glass'] and not s['replacement']
            else:
                assert not s['glass'] and len(s['replacement'])==5
                assert all(x['filter']=='none' for x in s['replacement'])
                if mode=='glass-css':assert all(x['shadow']!='none' for x in s['replacement'])
                if mode in ('glass-baked','glass-scenic'):
                    assert all(any(name in r for r in requests) for name in ['rim-nav.png','rim-time.png','rim-rail.png','rim-small.png']),requests
                    assert not bad,bad
                if mode=='glass-scenic':
                    assert s['phase']==phase
                    assert all(x['scene']==4 for x in s['replacement'])
                    assert all(x['geometry'] for x in s['replacement'] if x['rect']['width']>0)
                    assert all(any('scene-'+ph+'.webp' in r for r in requests) for ph in ['day','dawn','evening','night'])
                    print(device,'scenic geometry',[(x['host'],x.get('geometry')) for x in s['replacement']],flush=True)
                    p.evaluate("window.scrollTo(0,800)")
                    p.wait_for_timeout(250)
            if phase=='day':heights.append(s['height'])
            assert not errors,errors
            print(device,mode,'pass',s['phase'],'height',s['height'],'optics',len(s['glass']),len(s['replacement']),'fps',s['fps'],flush=True)
            p.close()
        assert len(set(heights))==1,heights
        browser.close()
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    jobs=[pool.submit(run,False),pool.submit(run,True)]
    for j in jobs:j.result()
