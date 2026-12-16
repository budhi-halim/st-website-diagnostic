from playwright.sync_api import sync_playwright
import time, json
from urllib.parse import urlparse
import shutil
base='http://127.0.0.1:8765'
with sync_playwright() as pw:
    chrome=shutil.which('google-chrome') or shutil.which('chromium')
    assert chrome, 'Chrome unavailable'
    browser=pw.chromium.launch(executable_path=chrome,headless=True,args=['--no-sandbox','--ignore-certificate-errors'])
    for name,viewport,dpr,mobile in [('desktop',{'width':1440,'height':900},1.5,False),('mobile',{'width':393,'height':850},3,True)]:
        context=browser.new_context(viewport=viewport,device_scale_factor=dpr,is_mobile=mobile,has_touch=mobile,ignore_https_errors=True)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        requests=set()
        page.on('request',lambda r: requests.add(urlparse(r.url).path) if '/assets/photos/' in r.url else None)
        page.goto(base+'/en/landscape/?time=day',wait_until='domcontentloaded',timeout=30000)
        page.wait_for_function("document.body.dataset.ready==='true' && document.querySelectorAll('img[data-responsive-selected]').length>=20",timeout=30000)
        try:
            page.wait_for_function("!document.documentElement.classList.contains('booting')",timeout=40000)
        except Exception:
            basic=page.locator('[data-loader-basic]')
            if basic.is_visible():
                print(name,'external effects did not finish, testing basic mode',flush=True)
                basic.click()
                page.wait_for_function("!document.documentElement.classList.contains('booting')",timeout=10000)
            else: raise
        imgs=page.evaluate("""()=>[...document.querySelectorAll('img[data-responsive-selected]')].map(i=>({width:i.clientWidth,height:i.clientHeight,fit:getComputedStyle(i).objectFit,selected:Number(i.dataset.responsiveSelected),src:i.src,complete:i.complete,natural:i.naturalWidth,original:i.dataset.photoOriginal}))""")
        assert len(imgs)>=20
        assert all(i['complete'] and i['natural']>0 for i in imgs), imgs
        print(name,'images',len(imgs),'chosen',[(i['original'].split('/')[-1],i['selected']) for i in imgs],flush=True)
        assert any('/responsive/' in i['src'] for i in imgs)
        print(name,'full originals requested before viewer',[r for r in requests if '/responsive/' not in r],flush=True)
        hero=page.locator('img[data-photo-original$="produk-full-5184.webp"]')
        hero.scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        initial=int(hero.get_attribute('data-responsive-selected'))
        print(name,'hero initial',page.evaluate('()=>({dpr:devicePixelRatio,scale:visualViewport.scale,rect:document.querySelector(\'img[data-photo-original$="produk-full-5184.webp"]\').getBoundingClientRect().toJSON()})'),flush=True)
        if mobile:
            cdp=context.new_cdp_session(page)
            cdp.send('Emulation.setPageScaleFactor',{'pageScaleFactor':2})
            page.wait_for_function("(window.visualViewport?.scale||1)>1.5")
            page.wait_for_function(f"Number(document.querySelector('img[data-photo-original$=\"produk-full-5184.webp\"]').dataset.responsiveSelected)>{initial}",timeout=12000)
            upgraded=int(hero.get_attribute('data-responsive-selected'))
            cdp.send('Emulation.setPageScaleFactor',{'pageScaleFactor':1})
            page.wait_for_function(f"Number(document.querySelector('img[data-photo-original$=\"produk-full-5184.webp\"]').dataset.responsiveSelected)<{upgraded}",timeout=12000)
            print(name,'pinch zoom',initial,'->',upgraded,'->',hero.get_attribute('data-responsive-selected'),flush=True)
        else:
            cdp=context.new_cdp_session(page)
            cdp.send('Emulation.setDeviceMetricsOverride',{'width':1440,'height':900,'deviceScaleFactor':3,'mobile':False})
            page.wait_for_function('devicePixelRatio===3')
            page.evaluate("window.dispatchEvent(new Event('resize'))")
            print(name,'emulated DPR',page.evaluate('devicePixelRatio'),flush=True)
            page.wait_for_function(f"Number(document.querySelector('img[data-photo-original$=\"produk-full-5184.webp\"]').dataset.responsiveSelected)>{initial}",timeout=12000)
            upgraded=int(hero.get_attribute('data-responsive-selected'))
            cdp.send('Emulation.setDeviceMetricsOverride',{'width':1440,'height':900,'deviceScaleFactor':1.5,'mobile':False})
            page.wait_for_function('devicePixelRatio===1.5')
            page.evaluate("window.dispatchEvent(new Event('resize'))")
            page.wait_for_function(f"Number(document.querySelector('img[data-photo-original$=\"produk-full-5184.webp\"]').dataset.responsiveSelected)<{upgraded}",timeout=12000)
            print(name,'DPR',initial,'->',upgraded,'->',hero.get_attribute('data-responsive-selected'),flush=True)
        button=page.locator('.product-grid [data-product-open]').first
        button.scroll_into_view_if_needed()
        button.click()
        page.wait_for_function("document.querySelector('#product-dialog').open && document.querySelector('[data-modal-img]').naturalWidth>0",timeout=15000)
        assert '/responsive/' not in page.locator('[data-modal-img]').get_attribute('src')
        print(name,'viewer original',page.locator('[data-modal-img]').evaluate('i=>i.naturalWidth'),flush=True)
        page.locator('#product-dialog [data-close-dialog]').first.click()
        page.wait_for_function("!document.querySelector('#product-dialog').open && !document.querySelector('[data-modal-img]').getAttribute('src')",timeout=10000)
        print(name,'viewer released, page errors',errors,flush=True)
        assert not errors,errors
        context.close()
    browser.close()
