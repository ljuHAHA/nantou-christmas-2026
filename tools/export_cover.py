"""Export the public LINE preview from the handbook's HTML poster (maintainer tool)."""
import argparse
from getpass import getpass
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRINT_LAYOUT = """
.wrap {max-width:none;width:1200px;padding:0}
.masthead {display:none}
.poster {width:1200px;height:630px;grid-template-columns:.87fr 1.13fr;
  grid-template-rows:1fr 100px;border-radius:0;padding:20px 28px 0}
.poster:before {inset:15px;border-color:#caaa76;border-radius:4px}
.poster-scene {align-self:center}
.poster-copy {padding-top:35px}
.poster-sprig {width:90px;top:26px;left:34px}
.poster-ribbon {width:77px;top:32px;right:34px}
.poster-edition {font-size:15px}
.poster-script {font-size:45px;margin:12px 0}
.poster-title {font-size:81px}
.poster-group {font-size:28px}
.poster-wish {font-size:21px}
.poster-facts {align-self:start;margin:0 40px;padding:17px;gap:25px}
.poster-facts span {font-size:21px}
.poster-facts .icon {width:23px;height:23px}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000/")
    parser.add_argument("--executable", help="Path to an installed Chromium")
    args = parser.parse_args()
    pin = getpass("旅行手冊密語：")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.executable)
        page = browser.new_page(viewport={"width": 1250, "height": 720},
                                reduced_motion="reduce", service_workers="block")
        page.goto(args.url)
        page.locator("#entry-pin").fill(pin)
        page.locator("#handbook").wait_for()
        page.add_style_tag(content=PRINT_LAYOUT)
        page.evaluate("document.fonts.ready")
        page.wait_for_function("document.querySelector('.poster-scene use').getBBox().width > 0")
        output = ROOT / "assets/christmas/travel-invitation-2026.png"
        page.locator(".poster").screenshot(path=str(output))
        browser.close()
        print(output)


if __name__ == "__main__":
    main()
