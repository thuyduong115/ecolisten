"""Run with Python Playwright and Chrome against a local or deployed Pages URL."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(7000)
    page.goto(sys.argv[1], wait_until="domcontentloaded")
    assert page.title() == "EcoListen"
    for width, lang in [(1440, "vi"), (390, "en"), (390, "ko")]:
        page.set_viewport_size({"width": width, "height": 850})
        page.select_option("select#language", lang)
        for role in ["resident", "corp", "admin"]:
            page.locator("#"+role).click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if role == "resident":
                assert page.locator(".plant").count() == 42
                page.locator(".leaflet-container").wait_for()
                page.locator(".plant").first.click()
                page.locator(".leaflet-popup").wait_for()
            if role == "corp":
                assert page.locator("details").count() == 13
                assert page.locator(".avoid").count() == 7
                page.locator("summary").first.click()
            if role == "admin":
                page.locator("#reset").click()
                assert page.locator("[aria-current=step]").get_attribute("data-step") == "4"
                page.locator("#false").click()
                assert not page.locator("#advance").count()
                page.locator("#reset").click()
                for step in [5, 6, 4, 5, 6, 7]:
                    page.locator("#unclear" if step == 4 else "#advance").click()
                    assert page.locator("[aria-current=step]").get_attribute("data-step") == str(step)
                assert not page.locator("#advance").count()
        print(width, lang, "42 projects, 13 decisions, review flow OK")
    page.route("https://tile.openstreetmap.org/**", lambda route: route.abort())
    page.reload(wait_until="domcontentloaded")
    page.locator("#tileStatus").wait_for()
    assert page.locator(".leaflet-overlay-pane path").count() >= 3, "missing fallback geography"
    assert page.locator(".plant").count() == 42
    print("Offline map layers OK")
    assert not errors, errors
    browser.close()
