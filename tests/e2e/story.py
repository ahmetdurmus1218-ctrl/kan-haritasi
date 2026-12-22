"""Bana anlat: rapor yükle → onayla → özet → 3 adım → doktor sayfası.

Kullanım: python3 tests/e2e/story.py [ekran-görüntüsü-klasörü]
  KH_VIEW=phone|small|land|desktop   KH_THEME=light   KH_REPORT=<fixtures/reports dosyası>   KH_CRITICAL=1 (hemoglobin 5,2 yapılır)
"""
import os
import re
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SHOTS = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "tests/e2e/.shots")
SHOTS.mkdir(parents=True, exist_ok=True)
URL = os.environ.get("KH_URL", "http://localhost:4173/")
VIEWS = {"phone": (390, 844), "small": (360, 640), "land": (844, 390), "desktop": (1366, 900)}
VIEW = os.environ.get("KH_VIEW", "phone")
REPORT = ROOT / "fixtures/reports" / os.environ.get("KH_REPORT", "sentetik-kan-tahlili.pdf")
SCALE = float(os.environ.get("KH_SCALE", "1"))
PASS = "cok-gizli-parola-2026"
problems: list[str] = []


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg, flush=True)
    if not cond:
        problems.append(msg)


# Yazı alanı: taşma, kesilme, ekran dışına çıkan ya da küçük düğme var mı
LAYOUT = """() => {
  const out = [];
  const W = innerWidth, H = innerHeight;
  if (document.documentElement.scrollWidth > W + 1) out.push('sayfa yatay taşıyor');
  const root = document.querySelector('[data-testid=story],[data-testid=doctor-sheet]');
  const t = document.querySelector('[data-testid=story-text]');
  if (t) {
    if (t.scrollWidth > t.clientWidth + 1) out.push('yazı alanı yatay taşıyor');
    if (t.clientHeight < 110) out.push('yazı alanı çok kısa ' + t.clientHeight);
  }
  for (const e of root.querySelectorAll('a,button')) {
    const r = e.getBoundingClientRect();
    if (!r.width) continue;
    if (r.left < -1 || r.right > W + 1) out.push('taşan düğme: ' + e.innerText);
    if (r.height < 40) out.push('küçük düğme: ' + e.innerText + ' ' + r.height);
    if (e.scrollWidth > e.clientWidth + 1) out.push('düğme yazısı sığmıyor: ' + e.innerText);
  }
  const next = document.querySelector('[data-testid=story-next]');
  if (next) { const r = next.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < 0) out.push('ana düğme ekran dışında'); }
  const bad = root.innerText.match(/undefined|null|NaN|\\[object/);
  if (bad) out.push('bozuk yazı: ' + bad[0]);
  return out;
}"""
# 3B alan gerçekten bir şey çiziyor mu (tek renk değil)
DRAWN = """() => new Promise((res) => requestAnimationFrame(() => {
  const c = document.querySelector('[data-testid=story-stage] canvas'); if (!c) return res(0);
  const k = document.createElement('canvas'); k.width = 64; k.height = 48; const g = k.getContext('2d');
  g.drawImage(c, 0, 0, 64, 48); const d = g.getImageData(0, 0, 64, 48).data; let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40) n++;
  res(n / (64 * 48));
}))"""


def stage(page, view, at):
    s = page.locator("[data-testid=story-stage]")
    t = time.time()
    while time.time() - t < 60:
        if s.count() and s.get_attribute("data-view") == view and s.get_attribute("data-ready") == "true":
            break
        page.wait_for_timeout(100)
    check(s.get_attribute("data-view") == view and s.get_attribute("data-ready") == "true", f"{at}: 3B görünüm '{view}' hazır")
    # Kamera otursun
    page.wait_for_timeout(1800)


def layout(page, at):
    bad = page.evaluate(LAYOUT)
    check(not bad, f"{at}: yerleşim {bad or 'tamam'}")


def shot(page, name):
    page.screenshot(path=SHOTS / f"{VIEW}-{name}.png")


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    w, h = VIEWS[VIEW]
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=SCALE, has_touch=VIEW != "desktop", accept_downloads=True, color_scheme="light" if os.environ.get("KH_THEME") == "light" else "dark")
    ctx.set_default_timeout(60000)
    page = ctx.new_page()
    console, external = [], []
    page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    page.on("request", lambda r: external.append(r.url) if not r.url.startswith((URL.rstrip("/"), "blob:", "data:")) else None)
    # Cihazda Türkçe ses varmış gibi: okunan metin kaydedilir
    page.add_init_script("""(() => {
      const voice = { lang: 'tr-TR', localService: true, name: 'Deneme', default: true, voiceURI: 'x' };
      window.__said = []; window.__cancel = 0;
      const synth = { speaking: false, getVoices: () => (window.__slow ? [] : [voice]), cancel() { window.__cancel++; this.speaking = false; }, speak(u) { window.__said.push(u.text); this.speaking = true; }, addEventListener(_, f) { setTimeout(() => { window.__slow = 0; f(); }, 500); }, removeEventListener() {} };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } addEventListener() {} };
    })()""")
    page.goto(URL)
    if os.environ.get("KH_THEME"):
        page.evaluate("(t) => localStorage.setItem('kh.setting.theme', JSON.stringify(t))", os.environ["KH_THEME"])
        page.reload()
    page.fill("#pass", PASS)
    page.fill("#confirm", PASS)
    page.check("input[type=checkbox]")
    page.get_by_role("button", name="Kasayı oluştur").click()
    page.get_by_test_id("home").wait_for()

    # ---------------------------------------------------------------- sonuç yokken
    page.goto(URL + "#/anlat/son")
    page.get_by_test_id("story-empty").wait_for()
    check(page.get_by_role("button", name="Tahlil yükle").count() == 1, "sonuç yokken: tahlil yükleme yolu gösteriliyor")

    # ---------------------------------------------------------------- yükle ve onayla
    page.goto(URL + "#/ekle")
    page.set_input_files("input[type=file][multiple]", [str(REPORT)])
    page.get_by_role("button", name="Aç ve oku").click()
    page.get_by_text("Sonuçları onayla").wait_for()
    page.wait_for_timeout(500)
    rows = page.get_by_test_id("review-row")
    check(rows.count() >= 5, f"onay: net okunan {rows.count()} satır kısa listede")
    shot(page, "0-onay")
    first = rows.first
    key = first.get_attribute("data-test")
    first.locator("button").first.click()
    check(page.get_by_label("Değer").count() >= 1, f"onay: satıra dokununca düzenleme açılıyor ({key})")
    page.get_by_role("button", name="Kapat").first.click()
    check(page.locator(f"[data-testid=review-row][data-test={key}]").count() == 1, "onay: satır yeniden kapanıyor")
    if os.environ.get("KH_CRITICAL"):
        page.locator("[data-testid=review-row][data-test=hemoglobin] button").first.click()
        page.get_by_label("Değer").first.fill("5,2")
        check(page.get_by_label("Değer").first.input_value() == "5,2", "onay: düzeltirken satır yerinde kalıyor")
    page.locator("button:has-text('Onayla ve kaydet')").click()
    page.get_by_test_id("open-story").click()

    # ---------------------------------------------------------------- özet
    story = page.get_by_test_id("story")
    story.wait_for()
    stage(page, "all", "özet")
    body = page.get_by_test_id("story-text").inner_text()
    check(bool(re.search(r"\d+ sonucun \d+ tanesi aralıkta, \d+ tanesi aralık dışında", body)), "özet: kaç sonucun aralık dışında olduğu yazıyor")
    if os.environ.get("KH_CRITICAL"):
        banner = page.get_by_test_id("story-critical")
        check(banner.count() == 1 and "Hemoglobin" in banner.inner_text(), "acil: uyarı en üstte ve hangi değer olduğunu söylüyor")
        check(page.get_by_test_id("story-topic").first.get_attribute("data-topic") == "kan" and "5,2" in page.get_by_test_id("story-topic").first.inner_text(), "acil: ilgili konu ilk sırada")
        check("Beklememesi gereken" in page.get_by_test_id("story-title").inner_text(), "acil: başlık bunu söylüyor")
    else:
        check(page.get_by_test_id("story-critical").count() == 0, "acil değer yokken acil uyarısı yok")
    n = page.get_by_test_id("story-topic").count()
    check(1 <= n <= 3, f"özet: önce en çok 3 konu ({n})")
    if VIEW != "land":
        d = page.evaluate(DRAWN)
        check(d > 0.02, f"özet: vücut çiziliyor (%{d * 100:.0f})")
    layout(page, "özet")
    shot(page, "1-ozet")
    more = page.get_by_test_id("story-more")
    if more.count():
        more.click()
        check(page.get_by_test_id("story-topic").count() > 3, "özet: kalan konular da açılabiliyor")
    topics = page.get_by_test_id("story-topic").evaluate_all("(l) => l.map((e) => e.dataset.topic)")
    print("konular:", topics)

    # ---------------------------------------------------------------- sesli dinle
    page.get_by_test_id("story-listen").click()
    page.wait_for_function("window.__said.length > 0")
    said = page.evaluate("window.__said.join(' ')")
    check(len(said) > 40 and "undefined" not in said, f"ses: özet okunuyor ({said[:70]}…)")
    check("Durdur" in page.get_by_test_id("story-listen").inner_text(), "ses: düğme 'Durdur' oluyor")
    before = page.evaluate("window.__cancel")
    page.get_by_test_id("story-next").click()
    page.wait_for_function("(b) => window.__cancel > b", arg=before)
    page.get_by_test_id("story-listen").filter(has_text="Sesli dinle").wait_for()
    check(True, "ses: sayfa değişince okuma duruyor")
    # Ses hazırlanırken (yavaş telefon) sayfa değişirse eski sayfa okunmaz
    n = page.evaluate("window.__said.length")
    page.evaluate("() => { window.__slow = 1; document.querySelector('[data-testid=story-listen]').click(); document.querySelector('[data-testid=story] a[aria-label=Geri]').click(); }")
    page.wait_for_function("document.querySelector('[data-testid=story]').dataset.step === '0'")
    page.wait_for_timeout(2000)
    check(page.evaluate("window.__said.length") == n and "Sesli dinle" in page.get_by_test_id("story-listen").inner_text(), "ses: hazırlanırken sayfa değişirse eski sayfa okunmuyor")
    page.evaluate("window.__slow = 0")
    page.get_by_test_id("story-next").click()

    # ---------------------------------------------------------------- her konu, 3 adım
    for i, topic in enumerate(topics):
        for step in (1, 2, 3):
            at = f"{topic}/{step}"
            page.wait_for_function("([t, s]) => { const e = document.querySelector('[data-testid=story]'); return e && e.dataset.topic === t && e.dataset.step === s; }", arg=[topic, str(step)])
            text = page.get_by_test_id("story-text").inner_text()
            if step == 1:
                stage(page, "organ", at)
            elif step == 2:
                stage(page, page.get_by_test_id("story-stage").get_attribute("data-view"), at)
                fact = page.get_by_test_id("story-fact").first.inner_text()
                check(bool(re.search(r"\d", fact)) and bool(re.search(r"aralık", fact)), f"{at}: kişinin kendi değeri ve aralığı yazıyor ({' '.join(fact.split())[:80]})")
            else:
                check("Beklemeden başvur" in text and "112" in text, f"{at}: sorular ve acil belirtiler")
            if step < 3 or VIEW in ("land", "desktop"):
                d = page.evaluate(DRAWN)
                check(d > 0.02, f"{at}: 3B alan çiziliyor (%{d * 100:.0f})")
            layout(page, at)
            shot(page, f"2-{i}-{topic}-{step}")
            page.get_by_test_id("story-next").click()

    # ---------------------------------------------------------------- doktor sayfası
    sheet = page.get_by_test_id("doctor-sheet")
    sheet.wait_for()
    layout(page, "doktor")
    shot(page, "3-doktor")
    lines = sheet.locator("tbody tr").count()
    check(lines >= 1, f"doktor: {lines} aralık dışı sonuç listeleniyor")
    with page.expect_download() as dl:
        page.get_by_role("button", name="Resim olarak kaydet").click()
    out = SHOTS / f"{VIEW}-doktor-sayfasi.png"
    dl.value.save_as(out)
    head = out.read_bytes()[:24]
    check(head[:8] == b"\x89PNG\r\n\x1a\n" and int.from_bytes(head[16:20], "big") == 1240, f"doktor: A4 resim kaydedildi ({out.stat().st_size // 1024} KB)")
    page.get_by_role("button", name="Geri").click()
    story.wait_for()
    check(story.get_attribute("data-topic") == "", "doktor: geri tuşu özete dönüyor")

    # ---------------------------------------------------------------- kaydırma, tarayıcı geri tuşu, tüm sonuçlar yolu
    page.goto(URL + f"#/anlat/son/{topics[0]}/1")
    page.wait_for_function("document.querySelector('[data-testid=story]')?.dataset.step === '1'")
    swipe = """(dx) => { const e = document.querySelector('[data-testid=story-text]'); const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + 40;
      const mk = (x) => new Touch({ identifier: 1, target: e, clientX: x, clientY: y });
      e.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x)], changedTouches: [mk(x)] }));
      e.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x + dx)] })); }"""
    page.evaluate(swipe, -120)
    page.wait_for_function("document.querySelector('[data-testid=story]').dataset.step === '2'")
    page.evaluate(swipe, 120)
    page.wait_for_function("document.querySelector('[data-testid=story]').dataset.step === '1'")
    check(True, "yazıda sola/sağa kaydırma adım değiştiriyor")
    page.goto(URL + "#/anlat/son/olmayan-konu/2")
    page.wait_for_function("document.querySelector('[data-testid=story]')?.dataset.step === '0'")
    check(True, "bilinmeyen konu adresi özete düşüyor")
    page.goto(URL + "#/sonuclar")
    page.get_by_test_id("open-story").click()
    story.wait_for()
    check(True, "Sonuçlarım sayfasından açılıyor")

    check(not console, f"konsolda hata yok {console[:3]}")
    check(not external, f"dışarı istek yok {external[:3]}")
    browser.close()

print("\n" + ("Tüm kontroller geçti" if not problems else f"{len(problems)} SORUN"))
sys.exit(1 if problems else 0)
