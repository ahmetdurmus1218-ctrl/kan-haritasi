from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
out=Path(os.getenv("SHOTS","shots/working"))
out.mkdir(exist_ok=True,parents=True)
pdfmetrics.registerFont(TTFont("D","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME_PATH'),args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={"width":390,"height":844})
 # Sade ana ekran (ayar): üç düğmeli başlangıç
 page.add_init_script("localStorage.setItem('kh.setting.homeStyle','\"simple\"')")
 errors=[]
 page.on("pageerror",lambda e:errors.append(str(e)))
 page.set_default_timeout(35000)
 page.goto(os.getenv("KH_URL","http://localhost:4173/"))
 for field in ['#pass','#confirm']:page.fill(field,"local-63-vault")
 page.check('input[type=checkbox]')
 def tap(text):page.get_by_text(text,exact=True).locator('visible=true').first.click()
 def home():
  tap("Ana Ekran")
  page.get_by_test_id("home").wait_for()
 def photo(key):
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("main").scrollWidth<=innerWidth')
  page.screenshot(path=out/(key+'.png'))
 def wait(js):
  for _ in range(150):
   if page.evaluate(js):return
   page.wait_for_timeout(85)
  raise AssertionError(js)
 def check(key,organ,focus="general",near=False):
  c=page.locator(f'canvas[data-drawn="{organ}"][data-focus="{focus}"]')
  c.wait_for()
  if not near:
   wait("Number(document.querySelector('canvas').dataset.reveal)===1")
   photo(key+'-wide')
   tap("Yaklaş")
  wait("Number(document.querySelector('canvas').dataset.zoom)>.99")
  photo(key)
  x=c.screenshot()
  page.wait_for_timeout(520)
  y=c.screenshot()
  assert x!=y
  if organ=='heart':
   wait("Number(document.querySelector('canvas').dataset.valve)>.28")
   photo(key+'-fill')
   wait("Number(document.querySelector('canvas').dataset.valve)<.05")
   photo(key+'-eject')
  print('PASS',key,focus,flush=True)
 tap("Kasayı oluştur")
 try:
  for i,(name,line,focus) in enumerate([
    ('specific','Mitral kapakta hafif yetersizlik izlendi.','mitral'),
    ('normal','Kalp boyutları normal sınırlardadır.','general'),
    ('uncertain','Mitral kapak değerlendirilemedi.','general')]):
   page.set_viewport_size({'width':[360,390,430][i],'height':844})
   f=out/(name+'.pdf')
   doc=Canvas(str(f));doc.setFont('D',12)
   for j,s in enumerate(['SENTETİK EKOKARDİYOGRAFİ RAPORU','BULGULAR',line,'SONUÇ','Klinik korelasyon önerilir.']):doc.drawString(50,750-j*30,s)
   doc.save()
   tap('Tahlil yükle')
   with page.expect_file_chooser() as chooser:tap("Dosya seç")
   chooser.value.set_files(str(f))
   tap("Aç ve oku")
   tap("Evet, Ultrason olarak aç")
   page.get_by_text('Normal işleyişi gör',exact=True).wait_for()
   photo(name+'-report')
   tap('Normal işleyişi gör')
   check(name,'heart',focus,True)
   assert line in page.locator("main").inner_text()
   home()
  for label,organ in [('Kalp','heart'),('Akciğerler','lungs'),('Böbrekler','kidneys'),('Karaciğer','liver'),('Pankreas','pancreas'),('Yemek borusu','esophagus'),('Kalın bağırsak','large-intestine'),('Gırtlak, nefes borusu ve bronşlar','airways')]:
   tap('Vücudu keşfet')
   tap(label)
   check(organ,organ)
   home()
  assert not errors,errors
 except Exception:
  print(errors,page.locator("body").inner_text()[:900])
  page.screenshot(path=out/'error.png')
  raise

