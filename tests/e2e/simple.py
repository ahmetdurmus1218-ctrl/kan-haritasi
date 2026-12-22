import os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[2]
out=root.parent/'proof63'
out.mkdir(exist_ok=True)
url=os.environ.get('KH_URL','http://localhost:4173/')
old='--old' in sys.argv
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv("CHROME_PATH"),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=browser.new_page(viewport={'width':390,'height':844}, reduced_motion="reduce")
 # Sade ana ekran (ayar): üç düğmeli başlangıç
 page.add_init_script("localStorage.setItem('kh.setting.homeStyle','\"simple\"')")
 page.on('pageerror',lambda e:print('ERROR',e))
 page.goto(url)
 page.fill('#pass','test-only-long-password')
 page.fill('#confirm','test-only-long-password')
 page.check('input[type=checkbox]')
 page.get_by_role('button',name='Kasayı oluştur').click()
 page.get_by_test_id('home').wait_for()
 def photo(name):
  page.wait_for_timeout(450)
  print(name,page.locator('body').inner_text()[:150],flush=True)
  page.screenshot(path=out/(name+'.png'))
  if not old: assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("main").scrollWidth<=innerWidth')
 for w in (360,390,430):
  page.set_viewport_size({'width':w,'height':820})
  photo(('before' if old else 'home')+str(w))
 if old:sys.exit()
 page.set_viewport_size({'width':390,'height':844})
 def tap(label):
  b=page.get_by_text(label,exact=True).locator('visible=true').first
  b.wait_for()
  b.click()
  print('tap',label,flush=True)
 def drawn(id,step):
  page.locator(f'canvas[data-drawn="{id}-{step}"]').wait_for(timeout=30000)
  photo(f'{id}-{step}')
 tap('Tahlil yükle')
 photo('upload')
 with page.expect_file_chooser() as fc: tap('Dosya seç')
 fc.value.set_files(str(root/'fixtures/reports/vitamin-mineral.pdf'))
 tap('Aç ve oku')
 page.get_by_text('Sonuçları onayla').wait_for(timeout=60000)
 photo('review')
 page.get_by_role('button',name='Onayla ve kaydet').click()
 page.get_by_role('button',name='Ferritin sonucunu aç').click()
 page.get_by_text('Vücutla ne bağlantısı var?').wait_for()
 for w in (360,390,430):
  page.set_viewport_size({'width':w,'height':820})
  photo('result'+str(w))
  assert '8,2' in page.locator('main').inner_text()
 tap('Normal işleyişi gör · Karaciğer')
 page.locator('canvas[data-drawn=liver]').wait_for()
 assert '8,2' in page.locator('main').inner_text()
 tap('Ayrıntılı eğitim turu')
 drawn('liver',0)
 for i,name in enumerate(['İçine gir','Nasıl çalışır?','Hücreye yaklaş'],1):
  tap(name)
  drawn('liver',i)
 tap('‹ Geri')
 drawn('liver',2)
 tap('Hücreye yaklaş')
 tap('Başka organ seç')
 photo('list')
 for idx,(label,key) in enumerate([('Kalp','heart'),('Akciğerler','lungs'),('Böbrekler','kidneys'),('Yumurtalıklar','ovaries'),('Kulak','ear')]):
  page.set_viewport_size({'width':[360,390,430][idx%3],'height':820})
  tap(label)
  tap('Ayrıntılı eğitim turu')
  drawn(key,0)
  for i,name in enumerate(['İçine gir','Nasıl çalışır?','Hücreye yaklaş'],1):
   tap(name)
   drawn(key,i)
  tap('Başka organ seç')
 tap('Ana Ekran')
 tap('Vücudu keşfet')
 tap('Kalp')
 tap('Ayrıntılı eğitim turu')
 tap('İçine gir')
 drawn('heart',1)
 tap('‹ Geri')
 drawn('heart',0)
 assert page.evaluate("Array.from(document.querySelectorAll('main button')).filter(b=>b.offsetWidth).every(b=>b.offsetHeight>=44)")
 print('PASS mobile journeys')
 for organ,step,kind in [('ic.tooth',7,'odontoblast'),('brain.meninges',6,'arachnoid'),('ear.vestibule',5,'hair'),('adipose',4,'fat')]:
  page.goto(url+f'#/ic/{organ}/{step}')
  page.locator(f'canvas[data-micro="{kind}"]').wait_for(timeout=60000)
  page.get_by_text('Şematik yakın plan',exact=False).first.wait_for()
  photo('micro-'+kind)
 print('PASS closeups')
