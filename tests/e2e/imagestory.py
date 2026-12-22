"""MR/BT "Bana anlat": rapor PDF'i yükle → özet → her konunun 3 adımı → doktor sayfası; doğru yer ışıklanıyor mu.

Kullanım: python3 tests/e2e/imagestory.py [ekran-görüntüsü-klasörü]
  KH_VIEW=phone|small|land|desktop   KH_THEME=light
"""
import io
import os
import re
import sys
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "tests/e2e/.shots")
SHOTS.mkdir(parents=True, exist_ok=True)
URL = os.environ.get("KH_URL", "http://localhost:4173/")
VIEWS = {"phone": (390, 844), "small": (360, 640), "land": (844, 390), "desktop": (1366, 900)}
VIEW = os.environ.get("KH_VIEW", "phone")
PASS = "cok-gizli-parola-2026"
problems: list[str] = []
# Yerleşim ölçütleri tahlil anlatımıyla aynı (story.py'den)
source = (ROOT / "tests/e2e/story.py").read_text(encoding="utf8")
LAYOUT = re.search(r'^LAYOUT = """(.*?)"""', source, re.S | re.M).group(1).replace("\\\\", "\\")

# dosya → (konu, ışıklanması gereken parça sayısı en az/en çok, metinde geçmesi gereken)
CASES = {
    "bel-mr-raporu.pdf": [("spine-l-disk-tasma", 4, 6, "protrüzyon"), ("spine-l-fitik", 1, 3, "L5"), ("spine-l-egrilik", 5, 12, "eğriliğ")],
    "toraks-bt-acil-raporu.pdf": [("lungs-pnomotoraks", 1, 3, "hava kaçtığı"), ("lungs-nodul", 1, 2, "8 mm")],
    "beyin-mr-raporu.pdf": [("brain-beyaz-odak", 1, 4, "noktalar"), ("airways-maksiller-sinus", 1, 1, "sinüs")],
}


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg, flush=True)
    if not cond:
        problems.append(msg)


def drawn(page):
    """3B alanın ekran görüntüsündeki belirgin noktaların oranı (sahne durduğunda da ölçülebilsin diye resimden)."""
    im = Image.open(io.BytesIO(page.get_by_test_id("story-stage").screenshot())).convert("RGB").resize((96, 72))
    b = im.tobytes()
    # Boya sarı-turuncu: kırmızı ve yeşil maviden belirgin yüksek (organların kendi rengi böyle değil)
    return sum(b[k] > b[k + 2] + 30 and b[k + 1] > b[k + 2] + 15 for k in range(0, len(b), 3)) / (96 * 72)


def ready(page, at):
    s = page.get_by_test_id("story-stage")
    t = time.time()
    while time.time() - t < 60 and not (s.count() and s.get_attribute("data-ready") == "true"):
        page.wait_for_timeout(100)
    check(s.get_attribute("data-ready") == "true", f"{at}: 3B görünüm hazır")
    page.wait_for_timeout(1500)
    return s


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    w, h = VIEWS[VIEW]
    ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=VIEW != "desktop", accept_downloads=True)
    ctx.set_default_timeout(60000)
    page = ctx.new_page()
    console, external = [], []
    page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    page.on("request", lambda r: external.append(r.url) if not r.url.startswith((URL.rstrip("/"), "blob:", "data:")) else None)
    page.goto(URL)
    if os.environ.get("KH_THEME"):
        page.evaluate("(t) => localStorage.setItem('kh.setting.theme', JSON.stringify(t))", os.environ["KH_THEME"])
        page.reload()
    page.fill("#pass", PASS)
    page.fill("#confirm", PASS)
    page.check("input[type=checkbox]")
    page.get_by_role("button", name="Kasayı oluştur").click()
    page.get_by_test_id("home").wait_for()

    for name, topics in CASES.items():
        page.goto(URL + "#/ekle")
        page.set_input_files("input[type=file][multiple]", [str(ROOT / "fixtures/imaging" / name)])
        page.get_by_role("button", name="Aç ve oku").click()
        page.wait_for_function("(n) => document.body.innerText.includes(n) && document.querySelector('[data-testid=open-story]')", arg=name.removesuffix(".pdf"))
        page.get_by_test_id("open-story").click()
        story = page.get_by_test_id("story")
        story.wait_for()
        ready(page, f"{name} özet")
        text = page.get_by_test_id("story-text").inner_text()
        got = page.get_by_test_id("story-topic").evaluate_all("(l) => l.map((e) => e.dataset.topic)")
        check(got == [t[0] for t in topics], f"{name}: konular {got}")
        check("teşhis değildir" in text and "filmin kendisine bakılmaz" in text, f"{name}: sınırı yazıyor")
        urgent = "acil" in name
        check(page.get_by_test_id("story-critical").count() == int(urgent), f"{name}: acil uyarısı {'var' if urgent else 'yok'}")
        if urgent:
            u = page.get_by_test_id("story-unclear")
            check(u.count() == 1 and "Mediastende" in u.text_content(), "anlaşılamayan cümle normal sayılmıyor, ayrıca gösteriliyor")
            check("değerlendirilememiştir" in page.get_by_test_id("story-not-assessed").text_content(), "değerlendirilemeyen yer ayrıca gösteriliyor")
        bad = page.evaluate(LAYOUT)
        check(not bad, f"{name} özet: yerleşim {bad or 'tamam'}")
        page.screenshot(path=SHOTS / f"{VIEW}-{name[:-4]}-0.png")
        page.get_by_test_id("story-next").click()
        for topic, lo, hi, word in topics:
            for step in (1, 2, 3):
                at = f"{topic}/{step}"
                page.wait_for_function("([t, s]) => { const e = document.querySelector('[data-testid=story]'); return e && e.dataset.topic === t && e.dataset.step === s; }", arg=[topic, str(step)])
                text = page.get_by_test_id("story-text").inner_text()
                if step == 1:
                    s = ready(page, at)
                    lit = int(s.get_attribute("data-lit"))
                    check(lo <= lit <= hi, f"{at}: yalnız raporda geçen yer ışıklı ({lit} parça)")
                    d = drawn(page)
                    check(d > 0.004, f"{at}: raporda geçen yer boyalı görünüyor (%{d * 100:.0f})")
                    check("kendisi değildir" in text, f"{at}: ışığın film olmadığı yazıyor")
                elif step == 2:
                    q = page.get_by_test_id("story-quote").first.inner_text()
                    check("Raporunda yazan" in q and "“" in q, f"{at}: raporun kendi cümlesi gösteriliyor")
                    check(word.lower() in text.lower(), f"{at}: '{word}' anlatılıyor")
                    if topic == "lungs-nodul":
                        check("bezelye" in page.get_by_test_id("story-size").inner_text(), f"{at}: ölçü günlük bir şeyle karşılaştırılıyor")
                        check("arttığı yazıyor" in text, f"{at}: önceki çekime göre artış söyleniyor")
                    if topic == "lungs-pnomotoraks":
                        check("nodül" not in text.lower(), f"{at}: başka bulgunun ölçüsü karışmıyor")
                else:
                    check("Beklemeden başvur" in text and "112" in text, f"{at}: sorular ve acil belirtiler")
                bad = page.evaluate(LAYOUT)
                check(not bad, f"{at}: yerleşim {bad or 'tamam'}")
                page.screenshot(path=SHOTS / f"{VIEW}-{name[:-4]}-{topic}-{step}.png")
                page.get_by_test_id("story-next").click()
        sheet = page.get_by_test_id("doctor-sheet")
        sheet.wait_for()
        check(page.get_by_test_id("sheet-quotes").locator("dt").count() >= len(topics), f"{name}: doktor sayfasında rapor cümleleri var")
        bad = page.evaluate(LAYOUT)
        check(not bad, f"{name} doktor: yerleşim {bad or 'tamam'}")
    with page.expect_download() as dl:
        page.get_by_role("button", name="Resim olarak kaydet").click()
    out = SHOTS / f"{VIEW}-rapor-doktor-sayfasi.png"
    dl.value.save_as(out)
    check(out.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n", "doktor sayfası resim olarak kaydedildi")

    # Rapor yazısı olmayan film: yorum yapılmaz
    page.goto(URL + "#/ekle")
    page.set_input_files("input[type=file][multiple]", [str(ROOT / "fixtures/imaging/mr-ekran-foto.jpg")])
    page.get_by_role("button", name="Aç ve oku").click()
    page.wait_for_url(re.compile(r"#/belge/"), timeout=90000)
    page.get_by_text("mr-ekran-foto").first.wait_for()
    check(page.get_by_test_id("open-story").count() == 0, "yazısı olmayan filmde 'Bana anlat' yok")
    doc = page.url.split("#/belge/")[1].split("/")[0]
    page.goto(URL + f"#/anlat/{doc}")
    page.get_by_test_id("story-empty").wait_for()
    check("radyolog" in page.get_by_test_id("story-empty").inner_text(), "filmin kendisi yorumlanmıyor, raporu yüklemesi söyleniyor")

    # Ana ekran ve Sonuçlar da aynı anlatıma götürür
    page.goto(URL + "#/")
    page.get_by_test_id("home").wait_for()
    check(page.get_by_test_id("open-story").count() == 1, "ana ekranda 'Bana anlat' var")
    # Telefonda ayrı kutu, masaüstünde "Vücut özeti" maddesi
    u = page.get_by_text("raporunda bekletilmemesi gereken bir ifade var")
    u.first.wait_for()
    check(u.count() == 1 and u.first.is_visible(), "ana ekran: acil ifade taşıyan rapor söyleniyor")
    page.goto(URL + "#/sonuclar")
    page.get_by_test_id("open-story").click()
    page.get_by_test_id("story").wait_for()
    check(page.get_by_test_id("story-topic").count() >= 1, "Sonuçlar'dan en yeni raporun anlatımı açılıyor")

    check(not external, f"dış istek yok {external[:3]}")
    check(not console, f"konsol hatası yok {console[:3]}")
    browser.close()

print(f"\n{'TAMAM' if not problems else 'SORUN: ' + str(len(problems))}")
sys.exit(1 if problems else 0)
