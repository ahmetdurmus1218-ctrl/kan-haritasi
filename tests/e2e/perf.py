"""Akıcılık: bütün vücuttan organa geçerken bir karede kaç çizim çağrısı yapılıyor (birleşik ağlar çalışıyor mu).

Süre değil sayı ölçülür: ekran kartı olmayan makinede süre telefonu temsil etmez, çizim sayısı ise aynıdır.
Birleştirme yokken geçişte kare başına yaklaşık 1200 çizim yapılıyordu.
"""
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get("KH_URL", "http://localhost:4173/")
PASS = "cok-gizli-parola-2026"
LIMIT = 450
problems: list[str] = []
HOOK = """(() => {
  const P = WebGL2RenderingContext.prototype; window.__draw = 0; window.__frames = [];
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced']) { const o = P[n]; P[n] = function (...a) { window.__draw++; return o.apply(this, a); }; }
  let last = 0; const f = () => { if (window.__draw > last) window.__frames.push(window.__draw - last); last = window.__draw; requestAnimationFrame(f); }; requestAnimationFrame(f);
})()"""


def check(cond, msg):
    print(("PASS " if cond else "FAIL ") + msg, flush=True)
    if not cond:
        problems.append(msg)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True).new_page()
    page.set_default_timeout(60000)
    page.add_init_script(HOOK)
    page.goto(URL)
    page.fill("#pass", PASS)
    page.fill("#confirm", PASS)
    page.check("input[type=checkbox]")
    page.get_by_role("button", name="Kasayı oluştur").click()
    page.get_by_test_id("home").wait_for()
    page.goto(URL + "#/vucut")
    page.get_by_test_id("explorer").wait_for()
    page.wait_for_timeout(9000)
    for route in ["vucut/yapi/liver", "vucut", "vucut/yapi/heart", "vucut"]:
        page.evaluate("() => { window.__frames.length = 0; }")
        page.evaluate("(r) => { location.hash = '#/' + r; }", route)
        page.wait_for_timeout(4000)
        # Ekran kartı olmayan yavaş makinede bir kare saniyeler sürebilir: yeterli kare birikene kadar beklenir
        for _ in range(52):
            if page.evaluate("window.__frames.length") > 2:
                break
            page.wait_for_timeout(500)
        frames = sorted(page.evaluate("window.__frames"))
        check(len(frames) > 2, f"{route}: geçiş çiziliyor ({len(frames)} kare)")
        if frames:
            typical = frames[len(frames) // 2]
            check(typical < LIMIT, f"{route}: kare başına {typical} çizim (sınır {LIMIT}; en çok {frames[-1]})")
    browser.close()

print(f"\n{'TAMAM' if not problems else 'SORUN: ' + str(len(problems))}")
sys.exit(1 if problems else 0)
