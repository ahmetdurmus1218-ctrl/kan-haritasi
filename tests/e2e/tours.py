"""Run against the built mobile app, with a new empty vault."""
import os,time
from pathlib import Path
from playwright.sync_api import sync_playwright
from nav3d import action,settle

url=os.getenv('KH_URL','http://localhost:4173/')
out=Path(os.getenv('SHOTS','shots/tours'))
out.mkdir(parents=True,exist_ok=True)
organs={'Mide':'stomach','İnce bağırsak':'small-intestine','Safra kesesi ve safra yolları':'gallbladder','İdrar yolları ve mesane':'urinary-tract','Dalak':'spleen','Tiroid ve paratiroid bezleri':'thyroid','Gözler':'eyes','Beyin':'brain'}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=browser.new_page(viewport={'width':390,'height':820},reduced_motion='reduce')
 # Sade ana ekran (ayar): üç düğmeli başlangıç
 page.add_init_script("localStorage.setItem('kh.setting.homeStyle','\"simple\"')")
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 def tap(name):
  page.get_by_text(name,exact=True).locator('visible=true').first.click()
 def start():
  page.get_by_test_id('home').wait_for()
  tap('Vücudu keşfet')
 def photo(key):
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("main").scrollWidth<=innerWidth')
  page.screenshot(path=out/(key+'.png'))
 page.goto(url)
 for field in ['#pass','#confirm']:page.fill(field,'synthetic-test-only-62')
 page.check('input[type=checkbox]')
 tap('Kasayı oluştur')
 page.get_by_test_id('home').wait_for()
 for i,(label,key) in enumerate(organs.items()):
  page.set_viewport_size({'width':[360,390,430][i%3],'height':820})
  start()
  tap(label)
  page.locator(f'canvas[data-drawn="{key}"]').wait_for()
  tap('Ayrıntılı eğitim turu')
  for step,button in enumerate(['','İçine gir','Nasıl çalışır?','Hücreye yaklaş']):
   t=time.monotonic()
   if button:tap(button)
   canvas=page.locator(f'canvas[data-drawn="{key}-{step}"]')
   canvas.wait_for()
   print('DRAW',key,step,round(time.monotonic()-t,2),flush=True)
   if step==2:
    before=canvas.screenshot()
    tap('Oynat')
    page.wait_for_timeout(1200)
    tap('Duraklat')
    assert before!=canvas.screenshot()
   photo(key+str(step))
  tap('‹ Geri')
  page.locator(f'canvas[data-drawn="{key}-2"]').wait_for()
  tap('Ana Ekran')
  page.get_by_test_id('home').wait_for()
 for label,key,route in [('Kalın bağırsak','large-intestine',[('','haustra'),('forward','haustra'),('forward','haustra'),('wall','wall')]),('Pankreas','pancreas',[('','duct'),('forward','islet'),('forward','duct'),('forward','islet')])]:
  start()
  tap(label)
  tap('İçine gir')
  a,_=settle(page,120,want={'interior':key})
  # Önce gerçek modelin kesiti gelir; hareketli şematik iç görünüm düğmeyle açılır
  page.get_by_test_id('section-toggle').click()
  a,_=settle(page,120,want={'interior':key})
  for n,(act,mesh) in enumerate(route):
   if act:a=action(page,act)
   print(key,a.get('stage'),a.get('scene'),page.locator('[data-testid=level-action]').all_text_contents(),flush=True)
   page.locator(f'canvas[data-kh-draw="{mesh}"]').wait_for(timeout=60000)
   photo(key+str(n))
  page.goto(url+"#/")
 assert not errors,errors
 print('PASS tours')
