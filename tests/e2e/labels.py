"""Uçtan uca: organların üstündeki noktalar, açılan yazı, dalış merceği, zaman çubuğu ve sonuç kartı.

  python3 tests/e2e/labels.py [klasör]                 etkileşimler + her tür sahneden örnekler
  KH_SWEEP=0/4 [KH_BODY=female] [KH_VIEW=small]
  [KH_FIRST=1] python3 tests/e2e/labels.py [klasör]    bütün iç dünyaların bütün basamakları (0. dilim / 4)

Her görünümde: modelin üstünde nokta var; noktalar panelin ve üst çubuğun altında kalmıyor; yazı yalnız dokununca
açılıyor, ekrana sığıyor, kendi noktasını örtmüyor ve kesilmiş değil.
"""
import json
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
PASS = "cok-gizli-parola-2026"
SWEEP = os.environ.get("KH_SWEEP")
BODY = os.environ.get("KH_BODY")
VIEWS = {"phone": (390, 844), "small": (360, 640), "desktop": (1280, 800)}
VIEW = os.environ.get("KH_VIEW", "phone")
problems: list[str] = []


def check(cond, msg):
    if not cond or not SWEEP:
        print(("PASS " if cond else "FAIL ") + msg, flush=True)
    if not cond:
        problems.append(msg)


STATE = """() => {
  const q = (s) => document.querySelector(s); const ex = q('[data-testid=explorer]'); if (!ex) return null;
  const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const L = q('[data-testid=labels]');
  const dots = [...document.querySelectorAll('[data-testid=anchor-dot]')].filter((e) => e.dataset.on === 'true').map((e) => ({ key: e.dataset.key, name: e.getAttribute('aria-label'), x: +e.dataset.ax, y: +e.dataset.ay, w: e.offsetWidth }));
  const b = q('[data-testid=anchor-label]');
  return { ...ex.dataset, root: box(ex), dock: box(q('[data-testid=level-dock]')), rail: box(q('[data-testid=scale-rail]')), labels: L?.dataset.state, dots,
    title: q('[data-testid=level-title]')?.innerText,
    open: b && getComputedStyle(b).opacity > 0.5 ? { box: box(b), text: b.innerText, clip: b.scrollWidth > b.clientWidth + 1 } : null };
}"""


def ready(page, timeout=60):
    t = time.time()
    s = None
    while time.time() - t < timeout:
        s = page.evaluate(STATE)
        if s and s.get("transition") == "idle" and s.get("scene") == s.get("targetScene") and s.get("labels") == "ready" and s.get("cameraMoving") != "true" and s["dots"]:
            return s
        page.wait_for_timeout(120)
    return s


def tap(page, key):
    """Noktaya dokun (hareketli nokta: tıklama olayı doğrudan düğmeye). False: nokta o anda yenilendi."""
    return page.evaluate("(k) => { const e = [...document.querySelectorAll('[data-testid=anchor-dot]')].find((d) => d.dataset.key === k); if (!e) return false; const r = e.getBoundingClientRect(); const o = { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; e.click(); return true; }", key)


def audit(page, at):
    s = ready(page)
    if not s or not s["dots"]:
        check(False, f"{at}: modelin üstünde nokta yok ({s and s.get('labels')}, {s and s.get('scene')})")
        return None
    dock, rail, root = s["dock"], s["rail"], s["root"]
    phone = VIEW != "desktop"
    for d in s["dots"]:
        x, y = d["x"] + root[0], d["y"] + root[1]
        inside = root[0] <= x <= root[2] and root[1] <= y <= root[3]
        under = bool(dock) and dock[0] < x < dock[2] and dock[1] + 24 < y < dock[3]
        above = bool(rail) and rail[0] < x < rail[2] and y < rail[3] - 14
        if not inside or under or above:
            check(False, f"{at}: '{d['name']}' noktası görünür alanın dışında ({x:.0f},{y:.0f})")
    pts = [(d["x"], d["y"]) for d in s["dots"]]
    near = min([((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5 for i, a in enumerate(pts) for b in pts[i + 1:]] or [99])
    if s.get("scene") == "body" and near < 24:
        check(False, f"{at}: noktalar üst üste ({near:.0f} px)")
    if s["open"]:
        check(False, f"{at}: yazı dokunmadan açık")
    # Hareketli sahnede nokta, okuma ile dokunma arasında yenilenebilir: güncel listeden yeniden seçilir
    for _ in range(10):
        d = s["dots"][0]
        if tap(page, d["key"]):
            break
        s = ready(page, 5)
        if not s or not s["dots"]:
            check(False, f"{at}: noktalar yenilenirken kayboldu")
            return None
    else:
        check(False, f"{at}: noktaya dokunulamadı")
        return s
    o = None
    t = time.time()
    while time.time() - t < 8:
        o = page.evaluate(STATE)
        if o["open"]:
            break
        page.wait_for_timeout(100)
    if o["open"]:
        page.wait_for_timeout(450)
        o = page.evaluate(STATE)
    b = o["open"]
    if not b:
        check(False, f"{at}: '{d['name']}' noktasına dokununca yazı açılmadı")
    else:
        x0, y0, x1, y1 = b["box"]
        lim = o["dock"][1] if phone and o["dock"] else root[3]
        me = next((q for q in o["dots"] if q["key"] == d["key"]), None)
        if x0 < root[0] - 1 or x1 > root[2] + 1 or y0 < root[1] or y1 > lim + 30:
            check(False, f"{at}: '{d['name']}' yazısı taşıyor ({[round(v) for v in b['box']]}, panel {lim:.0f})")
        if me and x0 < me["x"] + root[0] < x1 and y0 < me["y"] + root[1] < y1:
            check(False, f"{at}: yazı kendi noktasını örtüyor")
        if b["clip"] or "…" in b["text"] or len(b["text"].strip()) < 3 or re.search(r"undefined|null|\[object", b["text"]):
            check(False, f"{at}: yazı bozuk ({b['text']!r})")
    if not tap(page, d["key"]) and page.evaluate(STATE)["open"]:
        page.get_by_test_id("anchor-label").evaluate("(e) => e.click()")
    return s


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH") or None, args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    w, h = VIEWS[VIEW]
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, has_touch=VIEW != "desktop", reduced_motion="reduce" if SWEEP else "no-preference")
    ctx.set_default_timeout(60000)
    page = ctx.new_page()
    console: list[str] = []
    page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    page.goto(URL)
    if BODY:
        page.evaluate("(b) => localStorage.setItem('kh.setting.bodyModel', JSON.stringify(b))", BODY)
        page.reload()
    page.fill("#pass", PASS)
    page.fill("#confirm", PASS)
    page.check("input[type=checkbox]")
    page.get_by_role("button", name="Kasayı oluştur").click()
    page.get_by_test_id("home").wait_for()

    def go(route):
        page.goto(URL + "#/" + route)
        page.get_by_test_id("explorer").wait_for()
        page.wait_for_timeout(250)

    if SWEEP:
        part, of = (int(x) for x in SWEEP.split("/"))
        src = (ROOT / "tests/e2e/interiors.json").read_text(encoding="utf-8")
        todo = [(i, n) for i, n in json.loads(src).items()][part::of]
        seen = 0
        report = {}
        for organ, count in todo:
            for st in range(1, 2 if os.environ.get("KH_FIRST") else count + 1):
                at = f"{organ}/{st}"
                go(f"ic/{organ}/{st}")
                t = time.time()
                while time.time() - t < 30:
                    s = page.evaluate(STATE)
                    if s and s.get("interior") == organ and s.get("stageCount"):
                        break
                    page.wait_for_timeout(100)
                if st == 1:
                    check(s and s.get("stageCount") == str(count), f"{organ}: basamak sayısı {s and s.get('stageCount')} == {count}")
                a = audit(page, at)
                report[at] = {"scene": a and a["scene"], "section": a and a.get("section"), "dots": [d["key"] for d in a["dots"]] if a else []}
                late = ready(page, 10)
                if a and not late["dots"]:
                    check(False, f"{at}: yazı kapatılınca noktalar kayboldu")
                page.screenshot(path=str(SHOTS / f"{organ}-{st}.png"))
                seen += 1
        (SHOTS / f"rapor-{part}.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"PASS tarama {SWEEP}: {seen} görünüm" if not problems else f"FAIL tarama {SWEEP}: {seen} görünüm, {len(problems)} sorun")
    else:
        # ---------------------------------------------------------------- her tür sahneden örnek
        for r in ["ic/heart/1", "ic/kidneys/1", "ic/stomach/1", "ic/lungs/8", "ic/kidneys/9", "ic/ear/1", "vucut/yapi/liver", "vucut/yapi/brain"]:
            go(r)
            audit(page, r)
            check(True, f"{r}: noktalar ve açılan yazı")

        # ---------------------------------------------------------------- noktaya dokununca kan akar
        go("ic/heart/1")
        ready(page)
        tap(page, "p:heart|right-atrium")
        page.get_by_test_id("anchor-label").wait_for()
        check("Sağ kulakçık" in page.get_by_test_id("anchor-label").inner_text(), "kalp: sağ kulakçığın yazısı açıldı")
        check("Sağ kulakçık" in page.get_by_test_id("picked-info").inner_text(), "kalp: açıklaması altta")
        page.screenshot(path=str(SHOTS / "kalp-dokun.png"))
        tap(page, "p:heart|right-atrium")
        page.get_by_test_id("anchor-label").wait_for(state="detached")
        check(True, "kalp: ikinci dokunuş yazıyı kapatır")

        # ---------------------------------------------------------------- dalış: mercek, sayaç, ray
        WATCH = """() => { window.__dive = []; const t = () => { const z = document.querySelector('[data-testid=dive-zoom]')?.innerText; const m = document.querySelector('[data-testid=scale-marker]')?.style.left;
            const s = document.querySelector('[data-testid=explorer]')?.dataset.transition; if (z) window.__dive.push([s, z, parseFloat(m)]); window.__raf = requestAnimationFrame(t); }; t(); }"""

        def dive(act):
            page.evaluate(WATCH)
            page.locator(f"[data-testid=level-action][data-action={act}]").first.click()
            page.wait_for_function("() => window.__dive.length > 2 && document.querySelector('[data-testid=explorer]').dataset.transition === 'idle' && !document.querySelector('[data-testid=dive-zoom]')", timeout=90000)
            f = page.evaluate("() => { cancelAnimationFrame(window.__raf); return window.__dive; }")
            num = [float(z.replace("×", "").replace(".", "").replace(",", ".")) for _, z, _ in f]
            return num, [x[2] for x in f]

        go("ic/kidneys/1")
        ready(page)
        z, m = dive("wall")
        check(z[-1] > z[0] * 5 and all(b >= a * 0.999 for a, b in zip(z, z[1:])), f"dalış: büyütme sayacı artıyor (×{z[0]} → ×{z[-1]})")
        check(m[-1] > m[0], f"dalış: raydaki imleç ilerliyor (%{m[0]:.0f} → %{m[-1]:.0f})")
        ready(page)
        z, m = dive("back")
        check(z[-1] < z[0] and m[-1] < m[0], f"geri: sayaç ve imleç geri geliyor (×{z[0]} → ×{z[-1]})")

        # ---------------------------------------------------------------- iki parmağı kapatmak bir üst seviyeye çıkarır
        go("ic/kidneys/9")
        ready(page)
        page.wait_for_timeout(2000)
        cdp = ctx.new_cdp_session(page)
        for _ in range(4):
            if page.evaluate(STATE)["stage"] != "nephron" or page.evaluate(STATE)["transition"] != "idle":
                break
            pts = lambda d: [{"x": 195 - d, "y": 300, "id": 1}, {"x": 195 + d, "y": 300, "id": 2}]
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": pts(150)})
            for d in range(145, 25, -8):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": pts(d)})
                page.wait_for_timeout(40)
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            page.wait_for_timeout(700)
        s = ready(page)
        check(s.get("section") == "kidneys", f"iki parmak: nefrondan böbreğe çıkıldı ({s.get('scene')}, {s.get('section')})")

        # ---------------------------------------------------------------- zaman çubuğu
        go("ic/heart/14")
        ready(page)
        r = page.get_by_test_id("timeline-range")
        titles = []
        for v in (0.1, 0.35, 0.6, 0.9):
            b = r.bounding_box()
            page.mouse.click(b["x"] + b["width"] * v, b["y"] + b["height"] / 2)
            page.wait_for_timeout(400)
            titles.append(page.get_by_test_id("level-title").inner_text())
        check(len(set(titles)) == 4, f"zaman çubuğu: dört evrenin dördü ayrı ({titles})")
        page.screenshot(path=str(SHOTS / "kalp-cubuk.png"))

        # ---------------------------------------------------------------- sonuç: veri yoksa kart yok; varsa organın üstünde
        go("ic/kidneys/1")
        ready(page)
        check(page.get_by_test_id("result-card").count() + page.get_by_test_id("result-chip").count() == 0, "sonuç yokken kart gösterilmiyor")
        page.goto(URL + "#/belgeler")
        page.set_input_files("input[type=file][multiple]", [str(ROOT / "fixtures/reports/sentetik-kan-tahlili.pdf")])
        page.get_by_role("button", name="Aç ve oku").click()
        page.get_by_text("Sonuçları onayla").wait_for(timeout=60000)
        page.wait_for_timeout(500)
        sx = page.locator("select:has(option[value='female'])")
        if sx.count():
            sx.first.select_option("female")
        page.locator("button:has-text('Onayla ve kaydet')").click()
        page.get_by_role("heading", name="Sonuçlar").wait_for()
        for organ in ("kidneys", "liver"):
            go(f"ic/{organ}/1")
            ready(page)
            card = page.get_by_test_id("result-card")
            if card.count():
                t = card.inner_text()
                check(bool(re.search(r"\d", t)) and "tanı koydurmaz" in t, f"{organ}: sonuç kartı gerçek değeri gösteriyor, tanı koymuyor")
                page.screenshot(path=str(SHOTS / f"{organ}-sonuc.png"))
                break
        else:
            check(False, "böbrek/karaciğer sonucu varken kart görünmedi")
        go("ic/ear/1")
        ready(page)
        check(page.get_by_test_id("result-card").count() == 0, "kulak: ilişkili sonuç yokken kart yok (dalak kan sayımıyla ilişkili, orada kart doğru)")

    bad = [c for c in console if "favicon" not in c]
    check(not bad, f"konsolda hata yok {bad[:3]}")
    browser.close()

print(f"\n{len(problems)} sorun" if problems else "\nTüm kontroller geçti")
sys.exit(1 if problems else 0)
