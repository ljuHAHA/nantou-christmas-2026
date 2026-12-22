"""Check the type system and accessible viewport layout on the running handbook."""
import argparse
from playwright.sync_api import sync_playwright
from entry_flow import before_gift_reminder, unlock

PORTRAIT = [(320, 568), (375, 667), (390, 844), (393, 852), (430, 932)]
OTHER = [(768, 1024), (1280, 900), (844, 390), (667, 375)]
NUMBERS = """() => {
  const digit = document.createElement('span');
  digit.style.cssText = 'position:absolute;visibility:hidden;font:700 32px/1 var(--font-numeric);font-variant-numeric:tabular-nums';
  document.body.append(digit);
  const widths = Array.from('0123456789', n => {
    digit.textContent = n; return digit.getBoundingClientRect().width;
  });
  digit.remove(); return widths;
}"""


def check(browser, url):
    context = browser.new_context(is_mobile=True, has_touch=True, service_workers="block",
                                  reduced_motion="reduce")
    page = context.new_page()
    before_gift_reminder(page)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
    page.goto(url)
    page.set_viewport_size({'width': 320, 'height': 568})
    assert page.locator('#entry-pin').evaluate('n=>parseFloat(getComputedStyle(n).fontSize)') >= 16
    unlock(page)
    page.evaluate('document.fonts.ready')
    assert page.evaluate("Array.from(document.fonts).every(f => f.status === 'loaded')")
    for width, height in PORTRAIT + OTHER:
        page.set_viewport_size({'width': width, 'height': height})
        page.evaluate('scrollTo(0, 0)')
        assert page.evaluate('document.documentElement.scrollWidth === innerWidth'), width
        assert len(set(page.evaluate(NUMBERS))) == 1
        heading = page.locator('.poster-title').bounding_box()
        assert heading['x'] >= 0 and heading['x'] + heading['width'] <= width
        footer = page.locator('footer')
        footer.scroll_into_view_if_needed()
        nav = page.locator('#bottom-nav')
        if nav.is_visible():
            page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
            bottom = footer.bounding_box()
            assert bottom['y'] + bottom['height'] <= nav.bounding_box()['y'] + 1
            assert all(link.bounding_box()['height'] >= 44 for link in nav.locator('a').all())
        if width <= 760:
            cover = page.locator('.poster').bounding_box()
            facts = page.locator('.poster-facts').bounding_box()
            assert facts['x'] >= cover['x'] + 10
            assert facts['x'] + facts['width'] <= cover['x'] + cover['width'] - 10
            assert facts['y'] + facts['height'] <= cover['y'] + cover['height'] - 10
            footer.locator('summary').click()
            details = footer.locator('details').bounding_box()
            actions = footer.locator('.footer-actions')
            assert actions.bounding_box()['y'] >= details['y'] + details['height'] + 12
            for action in actions.locator('a, button').all():
                assert action.bounding_box()['height'] >= 44
                assert action.evaluate('''el => {
                    const range = document.createRange();
                    range.selectNodeContents(el);
                    return range.getClientRects().length === 1;
                }''')
            footer.locator('summary').click()
        if (width, height) in PORTRAIT:
            page.evaluate('scrollTo(0, 0)')
            bounds = page.locator('#meet-map').bounding_box()
            assert bounds['y'] + bounds['height'] <= nav.bounding_box()['y'], width
        print(f'{width}×{height} type, title, viewport and navigation OK')
    assert not errors, errors
    context.close()


def check_fallback(browser, url):
    context = browser.new_context(viewport={'width': 320, 'height': 568}, service_workers="block")
    context.route('**/*.woff2*', lambda route: route.abort())
    page = context.new_page()
    before_gift_reminder(page)
    page.goto(url)
    unlock(page)
    page.evaluate('document.fonts.ready')
    assert not page.evaluate("Array.from(document.fonts).some(f=>f.status === 'loaded')")
    assert page.locator('#trip-title').is_visible() and page.locator('#meet-map').is_visible()
    page.locator('#tab-1').click()
    assert page.locator('#timeline > li').count() == 8
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    print('All four webfonts unavailable: entry, cover, navigation and schedule OK')
    context.close()


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--url', default='http://localhost:3000/')
    args.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    args.add_argument('--executable')
    config = args.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, config.engine).launch(executable_path=config.executable)
        check(browser, config.url)
        check_fallback(browser, config.url)
        browser.close()
