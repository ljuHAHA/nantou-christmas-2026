"""Check the countdown on a running preview. Requires Python Playwright for QA only."""

import argparse
from entry_flow import enter_handbook
from datetime import datetime

from playwright.sync_api import sync_playwright


VIEWPORTS = [(320, 568), (360, 640), (375, 667), (390, 844), (430, 932), (1150, 900)]

# Ranges measure the text itself, including the CJK font selected by the browser.
MEASURE = """cell => {
  const box = cell.getBoundingClientRect();
  const value = cell.querySelector('b'), label = cell.querySelector('small');
  const original = value.textContent;
  function textBounds(node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  }
  function insideCircle(rect) {
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    return [rect.left, rect.right].every(x =>
      [rect.top, rect.bottom].every(y => Math.hypot(x - cx, y - cy) < box.width / 2));
  }
  const samples = label.textContent === '天' ? ['00', '99', '365'] : ['00', '59'];
  try {
    for (const sample of samples) {
      value.textContent = sample;
      const digits = textBounds(value), unit = textBounds(label);
      if (!insideCircle(digits) || !insideCircle(unit) || digits.bottom > unit.top)
        throw new Error(sample + label.textContent + ' exceeds its row or ornament');
    }
  } finally {
    value.textContent = original;
  }
  return [box.left, box.width, box.height];
}"""


def check(browser, url, width, height):
    mobile = width < 600
    context = browser.new_context(viewport={"width": width, "height": height},
                                  is_mobile=mobile, has_touch=mobile, service_workers="block")
    try:
        page = context.new_page()
        page.clock.set_fixed_time(datetime.fromisoformat("2026-12-02T12:00:00+08:00"))
        page.goto(url)
        page.locator("#entry-pin").fill("1425")
        enter_handbook(page)
        page.evaluate("document.fonts.ready")
        name = "湘涵小組・聖誕去旅行"
        assert page.title() == name
        assert page.locator('meta[property="og:title"]').get_attribute("content") == name
        assert page.get_by_role("heading", name=name, exact=True).is_visible()
        assert page.locator(".poster-title").text_content() == "聖誕去旅行"
        assert page.locator("#cover-dates").text_content() == "2026.12.25 — 12.26"
        assert page.locator("#cover-stay").text_content() == "四蒔旅宿"
        assert page.locator(".poster-facts").inner_text().count("南投・日月潭・台中") == 1
        assert page.locator(".cover + .christmas-park").count() == 1
        assert page.locator(".poster-title").evaluate("""el=>{
          const label = el.getBoundingClientRect(), art = document.querySelector('.poster-scene').getBoundingClientRect();
          return label.right <= art.left+1 || label.bottom <= art.top+1;
        }""")
        timer = page.locator("#count-units")
        page.locator(".actor-running").wait_for()
        assert timer.locator("small").all_text_contents() == ["天", "小時", "分鐘", "秒"]
        cells = [cell.evaluate(MEASURE) for cell in timer.locator(":scope > span").all()]
        assert all(abs(w - h) < 1 and abs(w - cells[0][1]) < 1 for _, w, h in cells)
        gaps = [right[0] - left[0] - left[1] for left, right in zip(cells, cells[1:])]
        assert min(gaps) >= 8 and max(gaps) - min(gaps) < 1
        assert abs(cells[0][0] - (width - cells[-1][0] - cells[-1][1])) < 1
        row = timer.bounding_box()
        assert page.locator(".park-stage").bounding_box()["y"] >= row["y"] + row["height"] - 0.1
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        if mobile:
            link = page.locator("#meet-map").bounding_box()
            assert link["y"] + link["height"] <= page.locator("#bottom-nav").bounding_box()["y"]
        print(f"{width}×{height} OK")
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000/")
    parser.add_argument("--engine", choices=["webkit", "chromium"], default="webkit")
    parser.add_argument("--executable", help="Use an existing browser executable")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = getattr(playwright, args.engine).launch(executable_path=args.executable)
        for viewport in VIEWPORTS:
            check(browser, args.url, *viewport)
        browser.close()
