"""Run with python tests/browser.py and system Chromium or Playwright Chromium."""
import http.server, json, shutil, threading, tempfile
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright

class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
    site=Path(directory)/'ameridle'
    site.mkdir()
    for f in Path.cwd().iterdir():
        if f.is_file(): shutil.copy(f,site)
    http=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=directory))
    threading.Thread(target=http.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(viewport=dict(width=375,height=812),reduced_motion='reduce',has_touch=True)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_default_timeout(5000)
    p.goto(f'http://127.0.0.1:{http.server_port}/ameridle/')
    p.wait_for_selector('#input:enabled')
    p.evaluate('navigator.serviceWorker.ready')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.evaluate("""async ()=>{
    const lib=await import('./game.js'), db=await (await fetch('./states.json')).json()
    window.pool=lib.schedule(db);window.cities=lib.catalog(db).byState
    window.travel=n=>{Date.now=()=>lib.resetAt(n)-5000;document.dispatchEvent(new Event('visibilitychange'))}
    travel(pool.findIndex(([c,id])=>c==='MI'&&id===db.MI.answers[0])+1)
    }""")
    layer=p.locator('#map > g')
    before=layer.get_attribute('transform')
    touch=p.context.new_cdp_session(p)
    def gesture(kind,coords):
        touch.send('Input.dispatchTouchEvent', dict(type='touch'+kind,touchPoints=[dict(x=x,y=y,id=i) for i,(x,y) in enumerate(coords)]))
    gesture('Start',[(130,350),(230,350)])
    gesture('Move',[(100,350),(260,350)])
    gesture('End',[])
    zoomed=layer.get_attribute('transform')
    assert zoomed!=before
    gesture('Start',[(130,350)])
    gesture('Move',[(150,360)])
    gesture('End',[])
    assert layer.get_attribute('transform')!=zoomed
    p.click('#reset')
    assert layer.get_attribute('transform')==before
    print('Pinch, pan and recenter passed')
    def enter(s):
        p.fill('#input',s)
        p.press('#input','Enter')
    def score(n): assert p.inner_text('#count')==str(n)
    enter('DC');score(0)
    enter('oh');enter('Ohio');score(1)
    enter('Michigan');score(2)
    enter('zzzz');assert 'couldn’t' in p.inner_text('#message')
    enter('Los Angeles');assert 'not a city in Michigan' in p.inner_text('#message')
    enter('Bear Lake');assert 'Several' in p.inner_text('#message');score(2)
    p.fill('#input','Dearb');p.locator('#options button').first.tap()
    enter('dearborn');score(3)
    enter('Lansing');enter('grand rapids');score(5)
    assert p.locator('#pins>g').count()==3
    p.click('#practice');score(0)
    enter('AK');score(1)
    p.click('#daily');score(5)
    p.evaluate('Object.defineProperty(navigator,"share",{configurable:true,value:async o=>window.shared=o.text})')
    enter('Detroit');score(6)
    p.click('#share')
    shared=p.evaluate('shared')
    assert 'Total: 6' in shared and '🟩' in shared and 'Detroit' not in shared and 'Michigan' not in shared
    p.click('#close')
    assert p.locator('form').is_hidden()
    print('Michigan, duplicates, autocomplete, out-of-state, sharing and practice passed')
    result=p.evaluate("""()=>{
    let visited=0
    for(const [i,[c,id]] of pool.entries()){
      travel(i+151)
      for(const guess of [c,cities[c].find(x=>x.id===id).name]){
       input.value=guess;document.querySelector('form').requestSubmit()
      }
      const marker=document.querySelector('#pins>g')
      if(!marker||!document.querySelector('form').hidden)throw Error(c+' '+id+' '+document.querySelector('#message').textContent)
      const pin=new DOMPoint(0,0).matrixTransform(marker.getScreenCTM())
      const r=document.querySelector('#map').getBoundingClientRect()
      if(pin.x<r.left||pin.x>r.right||pin.y<r.top||pin.y>r.bottom)throw Error('Off map '+c)
      visited++
    }
    travel(301)
    return visited
    }""")
    assert result==150
    print('150 browser puzzles passed with visible winning pins')
    p.evaluate("travel(pool.findIndex(([c,id])=>c==='HI'&&cities.HI.find(x=>x.id===id).name==='Honolulu')+451)")
    enter('HI');enter('Urban Honolulu');score(2)
    p.evaluate("delete navigator.share")
    p.context.grant_permissions(['clipboard-read','clipboard-write'])
    p.click('#share')
    p.wait_for_selector('#copied:not(:empty)')
    assert '🟩' in p.evaluate('navigator.clipboard.readText()')
    p.click('#close')
    p.click('#settings');p.select_option('#theme','Dark');p.check('#accessible');p.click('#close')
    for w in [320,390,768,1280]:
        p.set_viewport_size(dict(width=w,height=800))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate('travel(620)')
    enter('Alaska')
    p.click('#plus');p.click('#minus');p.click('#reset')
    data=p.evaluate('localStorage["am-history"]')
    p.context.set_offline(True)
    p.reload();p.wait_for_selector('#input:enabled')
    p.evaluate("""async()=>{const lib=await import('./game.js');Date.now=()=>lib.resetAt(620)-1000;document.dispatchEvent(new Event('visibilitychange'))}""")
    score(1)
    p.click('#practice');score(1)
    p.click('#daily');score(1)
    p.context.set_offline(False)
    worker=site/'sw.js'
    worker.write_text(worker.read_text().replace('prefix+"1"','prefix+"test2"').replace('prefix + "1"','prefix + "test2"'))
    p.evaluate('navigator.serviceWorker.ready.then(r=>r.update())')
    p.wait_for_function("async()=> (await caches.keys()).some(k=>k.endsWith('test2')) && (await caches.keys()).length===1")
    assert p.evaluate('localStorage["am-history"]')==data
    assert not errors, errors
    print('Layout, settings, offline resume and worker update passed')
    browser.close()
    http.shutdown()
