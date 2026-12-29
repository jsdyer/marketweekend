import functools, http.server, threading, shutil, os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def run():
    out = root / "browser-checks"
    out.mkdir(exist_ok=True)
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0),
        functools.partial(
            http.server.SimpleHTTPRequestHandler, directory=str(root / "dist")
        ),
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = os.getenv("LIVE_URL") or f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as p:
        opts = {
            "executable_path": os.getenv("BROWSER") or os.getenv("CHROMIUM_PATH") or shutil.which("google-chrome")
        }
        if os.getenv("LIVE_URL") and os.getenv("HTTPS_PROXY"):
            opts["proxy"] = {"server": os.environ["HTTPS_PROXY"]}
        b = p.chromium.launch(**opts)
        for width in [375, 1240]:
            t = b.new_page(
                viewport={"width": width, "height": 850}, ignore_https_errors=True
            )
            t.add_init_script(
                "Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true})"
            )
            t.route(
                "**/assets/tool-metrics.js*",
                lambda r: r.fulfill(
                    status=200, content_type="text/javascript", body=""
                ),
            )
            # Simulate a returning browser with an older copy of every unversioned
            # vendor asset. The HTML and nested import must avoid all three.
            for name in ("fees.mjs", "fees-model.mjs", "fees.css"):
                t.route("**/" + name, lambda route: route.fulfill(
                    status=200, content_type="text/css" if route.request.url.endswith(".css") else "text/javascript",
                    body="body{display:none}" if route.request.url.endswith(".css") else "throw Error('stale module')"
                ))
            errors = []
            t.on("pageerror", lambda e: errors.append(str(e)))
            t.goto(url, wait_until="domcontentloaded", timeout=90000)
            t.set_default_timeout(40000)
            t.locator("#ready").wait_for()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.screenshot(path=str(out / f"{width}.png"), full_page=True)
            t.fill("#date", "2026-12-26")
            t.dispatch_event("#date", "change")
            t.get_by_text("Holiday closure", exact=True).first.wait_for()
            assert "1 to confirm" in t.locator("#saturday").inner_text()
            assert "2 closed" in t.locator("#sunday").inner_text()
            t.select_option("#city", "Vancouver, BC")
            assert "1 closed" in t.locator("#sunday").inner_text()
            t.locator("#sunday").click()
            assert t.locator("#date").input_value() == "2026-12-27"
            assert "Kitsilano" in t.locator("#cards").inner_text()
            assert not t.get_by_text("Save to calendar").count()
            t.locator("#cards .closed button").click()
            assert t.locator("#date").input_value() == "2027-01-10"
            t.locator("#back-week").click()
            assert t.locator("#date").input_value() == "2027-01-03"
            t.locator("#forward-week").click()
            assert t.locator("#date").input_value() == "2027-01-10"
            t.reload(wait_until="domcontentloaded")
            t.locator("#ready").wait_for()
            assert t.locator("#city").input_value() == "Vancouver, BC"
            assert t.locator("#date").input_value() == "2027-01-10"
            t.fill("#date", "2026-12-12")
            t.dispatch_event("#date", "change")
            t.get_by_text("Save to calendar").first.wait_for()
            assert not errors, errors
            assert not t.locator("#error").inner_text()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.locator('a[href="./vendor-fees/"]').click()
            t.locator("#fee-results tbody tr").first.wait_for()
            assert t.locator("#fee-type button").count() == 3
            assert t.locator("#fee-type button").first.get_attribute("aria-pressed") == "true"
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.screenshot(path=str(out / f"fees-{width}.png"))
            t.goto(t.url + "#fee-history")
            cards = t.locator("#fee-examples article")
            cards.first.wait_for()
            assert cards.count() == 2
            assert "$25 more before tax" in cards.first.inner_text()
            assert "$508.50" in cards.first.inner_text() and "$536.75" in cards.first.inner_text()
            assert "Undated" in cards.last.inner_text() and "Saturday" in cards.last.inner_text()
            assert "$30.95" in cards.last.inner_text() and "$34.16" in cards.last.inner_text()
            assert not cards.last.locator(".big").count()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.locator("#fee-type button").nth(1).click()
            assert "Craft shows" in t.locator("#result-heading").inner_text()
            row = t.locator("#fee-results tbody tr").first
            assert row.locator("th a").get_attribute("href").startswith("https://")
            event = row.locator("th a").inner_text()
            t.fill("#search", event)
            assert event in t.locator("#fee-results").inner_text()
            t.locator("#edit-margin").click()
            assert t.evaluate("document.activeElement.id") == "margin"
            t.fill("#margin", "10")
            assert "sale" in row.locator(".amount").inner_text()
            assert "51 sales in 2025 and 54 sales in 2027" in cards.first.inner_text()
            assert "sales" not in cards.last.inner_text()
            t.locator("#fee-history").screenshot(path=str(out / f"history-{width}.png"))
            t.fill("#search", "__no results expected__")
            assert "No matching fees" in t.locator("#filtered").inner_text()
            t.locator("#reset").click()
            t.locator("#fee-results tbody tr").first.wait_for()
            assert not t.locator("#search").input_value()
            assert "51 sales" not in cards.first.inner_text()
            t.locator("#fee-type button").nth(2).click()
            assert "Whole convention" in t.locator("#filtered").inner_text()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert not errors, errors
            assert not t.locator("#error").inner_text()
            t.close()
        b.close()
    server.shutdown()


if __name__ == "__main__":
    run()
