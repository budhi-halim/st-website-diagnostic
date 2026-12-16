from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import shutil
base='http://127.0.0.1:8765'
modes=['baseline','original-photos','small-photos','no-refraction','no-backdrop','no-sunbeams','no-depth','no-foliage-filter','no-foliage','native-navigation','combined','lightweight']
with sync_playwright() as pw:
    chrome=shutil.which('google-chrome') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=chrome,headless=True,args=['--no-sandbox','--ignore-certificate-errors'])
    context=browser.new_context(viewport={'width':1440,'height':900},device_scale_factor=1.5,ignore_https_errors=True)
    page=context.new_page()
    page.goto(base)
    assert page.locator('a[data-mode]').count()==24
    print('Selector has 24 links',flush=True)
    for mode in modes:
        page=context.new_page()
        errors=[]
        requests=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('request',lambda r: requests.append(urlparse(r.url).path))
        page.goto(base+'/en/landscape/?time=day&diag='+mode,wait_until='domcontentloaded',timeout=30000)
        page.wait_for_function("document.body.dataset.ready==='true' && document.querySelectorAll('img[data-responsive-selected]').length>=20",timeout=30000)
        page.wait_for_function("!document.documentElement.classList.contains('booting')",timeout=45000)
        assert not page.locator('#diagnostic-fps').count()
        assert not any('/diagnostic-fps.js' in r for r in requests)
        state=page.evaluate("""()=>({mode:ST_DIAGNOSTIC.mode,glass:[...document.querySelectorAll('ft-glass')].map(e=>({backend:e.getAttribute('backend'),state:e.parentElement.dataset.glassBackend})),sun:!!document.querySelector('.forest-sunbeams'),filter:getComputedStyle(document.querySelector('.scene-branch')).filter,visibility:getComputedStyle(document.querySelector('.scene-branch')).visibility,photos:[...document.querySelectorAll('img[data-responsive-selected]')].map(e=>({src:e.src,ready:e.complete&&e.naturalWidth>0})),height:document.documentElement.scrollHeight})""")
        assert state['mode']==mode and all(x['ready'] for x in state['photos'])
        if mode=='no-refraction':
            assert state['glass'] and all(x['backend']=='css' for x in state['glass'])
            assert any(x['state']=='CSS backdrop' for x in state['glass']),state['glass']
        if mode in ('no-backdrop','combined','lightweight'): assert not state['glass']
        if mode in ('no-sunbeams','combined','lightweight'): assert not state['sun']
        if mode in ('no-foliage-filter','combined','lightweight'): assert state['filter']=='none'
        if mode in ('no-foliage','lightweight'): assert state['visibility']=='hidden'
        if mode in ('small-photos','lightweight'): assert all('/diagnostic-640/' in x['src'] for x in state['photos'])
        if mode=='original-photos': assert all('/responsive/' not in x['src'] and '/diagnostic-640/' not in x['src'] for x in state['photos'])
        if mode=='native-navigation':
            page.evaluate("document.querySelector('a[href=\"#contact\"]').click()")
            page.wait_for_function("window.scrollY>1000",timeout=10000)
            assert page.evaluate("document.querySelector('[data-navigation-world]').style.transform")=='' 
        assert not errors,errors
        print(mode,'clean pass',state['height'],state['glass'],flush=True)
        page.close()
    for lang,mode in [('en','baseline'),('id','no-backdrop'),('en','native-navigation')]:
        page=context.new_page()
        page.goto(base+'/'+lang+'/landscape/?time=day&diag='+mode+'&fps=1',wait_until='domcontentloaded',timeout=30000)
        page.wait_for_function("!document.documentElement.classList.contains('booting') && document.querySelector('#diagnostic-fps')?.textContent.includes('p95')",timeout=45000)
        page.evaluate("window.scrollBy(0,600)")
        page.wait_for_timeout(800)
        print(lang,mode,'FPS',page.locator('#diagnostic-fps').inner_text(),flush=True)
        page.close()
    browser.close()
