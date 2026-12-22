"""Check the ride dashboard and both full-screen restaurant menus on mobile."""
import argparse

from playwright.sync_api import expect, sync_playwright
from entry_flow import before_gift_reminder, unlock


def check_grid(page):
    cells = page.locator('#ride-totals > li')
    expect(cells.locator('strong')).to_have_text(['5', '5', '15', '20'])
    expect(cells.locator('span')).to_have_text(['台車', '位司機', '位乘客', '人同行'])
    assert cells.evaluate_all("""nodes => {
      const rects = nodes.map(n => n.getBoundingClientRect());
      return rects.every(r => r.top === rects[0].top && Math.abs(r.width - rects[0].width) <= 1)
        && nodes.every(n => n.scrollWidth <= n.clientWidth + 1);
    }""")
    expect(page.locator('#member-count')).to_be_hidden()
    expect(page.locator('#member-list > li')).to_have_count(5)


def check_reader(page, key, total, width):
    trigger = page.locator('#timeline [data-menu="' + key + '"]')
    trigger.click()
    dialog = page.locator('#menu-reader')
    expect(dialog).to_be_visible()
    size = dialog.bounding_box()
    assert abs(size['width'] - width) <= 1 and abs(size['height'] - page.viewport_size['height']) <= 1
    expect(page.locator('#menu-category option')).to_have_count(total)
    expect(page.locator('#menu-prev')).to_be_disabled()
    for index in range(total):
        page.locator('#menu-category').select_option(str(index))
        page.locator('#menu-page').evaluate('img => img.decode()')
        expect(page.locator('#menu-position')).to_have_text(f'{index + 1} / {total}')
        minimum_width = 1086 if key in ('lunch','pear') else 1400
        assert page.locator('#menu-page').evaluate('(e,w)=>e.naturalWidth>=w',minimum_width)
    expect(page.locator('#menu-next')).to_be_disabled()
    if total > 1:
        page.locator('#menu-prev').click()
        expect(page.locator('#menu-position')).to_have_text(f'{total - 1} / {total}')
        page.locator('#menu-next').click()
    page.locator('#menu-zoom').click()
    assert page.locator('#menu-canvas').evaluate('e=>e.scrollWidth>e.clientWidth')
    page.locator('#menu-zoom').click()
    assert page.locator('#menu-canvas').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    if key == 'pear':
        expect(page.locator('#menu-category option').first).to_have_text('梨子饗宴 · p.9')
        expect(page.locator('#menu-category optgroup').last).to_have_attribute('label','獨立套餐單')
        expect(dialog.locator('a[href*="pdf"],a[href*="_getfs"]')).to_have_count(0)
    elif key == 'lunch':
        page.locator('#menu-format').click()
        expect(page.locator('#menu-price-list table')).to_have_count(4)
        expect(page.locator('#menu-price-list tr')).to_have_count(24)
        expect(page.locator('#menu-price-list')).to_contain_text('擔仔麵（乾、湯；黃、意、陽）')
        expect(page.locator('#menu-price-list')).to_contain_text('燙青菜（地、大、空）')
        expect(page.locator('#menu-price-list a')).to_have_attribute('href','tel:0975294007')
        page.locator('#menu-format').click()
        expect(page.locator('#menu-page')).to_be_visible()
    if width == 375:
        page.keyboard.press('Escape')
    else:
        page.locator('#menu-close').click()
    expect(dialog).to_be_hidden()
    expect(trigger).to_be_focused()


def check(browser, url, size):
    width, height = size
    ctx = browser.new_context(viewport={'width':width, 'height':height}, is_mobile=True, has_touch=True,
                              reduced_motion='reduce', service_workers='block', ignore_https_errors=True)
    page = ctx.new_page()
    before_gift_reminder(page)
    errors = []
    menu_requests = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.on('request', lambda req: menu_requests.append(req.url) if '/assets/menus/' in req.url else None)
    page.goto(url)
    unlock(page)
    page.locator('#lookup-rides').click()
    for direction in ('rides', 'afterLunchRides', 'returnRides', 'rides'):
        page.locator('[data-direction=' + direction + ']').click()
        check_grid(page)
        if direction == 'returnRides':
            expect(page.locator('.flow-count')).to_have_text(['3 人', '2 人', '15 人'])
            expect(page.locator('.flow-note')).to_contain_text('返回高雄共 17 人')
            expect(page.locator('#member-list .early-return')).to_contain_text('孟穎載柏致')
        else:
            expect(page.locator('#return-flows')).to_be_hidden()
    for name, role in [('孟穎','你是回程司機'), ('柏致','司機 孟穎')]:
        field = page.locator('#member-search')
        field.fill(name)
        field.press('Enter')
        card = page.locator('#personal-card')
        expect(card).to_contain_text(role)
        expect(card).to_contain_text('好友婚禮')
        expect(card).to_contain_text('返程時間依個別安排')
    assert not menu_requests
    expect(page.locator('#timeline .stop-time').nth(3)).to_have_text('13:00')
    check_reader(page, 'lunch', 1, width)
    check_reader(page, 'dinner', 8, width)
    page.locator('#tab-1').click()
    expect(page.locator('#timeline>li').last).to_contain_text('孟穎車另行提前返程')
    dinner = page.locator('.stop-card', has_text='晚餐｜梨子咖啡')
    expect(dinner.locator('img')).to_have_count(0)
    expect(dinner.locator('.menu-trigger')).to_have_count(1)
    expect(dinner).to_contain_text('每人低消 NT$500')
    expect(dinner).to_contain_text('NT$10／半小時')
    for text, link in [('梨子咖啡官方網站','https://www.pearcafe.com.tw'),
                       ('餐廳導航','https://maps.app.goo.gl/Ky1RFCyMcwF39EzK8?g_st=ic'),
                       ('停車場導航','https://maps.app.goo.gl/mCtCSbaKSMGyjXdb9?g_st=il')]:
        btn = dinner.get_by_role('link',name=text)
        expect(btn).to_have_attribute('href', link)
        assert btn.get_attribute('target') == '_blank' and 'noopener' in btn.get_attribute('rel')
    check_reader(page, 'pear', 11, width)
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    assert not errors, errors
    ctx.close()
    print(f'{width}×{height} · three ride stages, personal roles, 1+8+11 menu pages, zoom, return focus and dinner links OK',flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['chromium','webkit'], default='chromium')
    parser.add_argument('--executable')
    parser.add_argument('--quick', action='store_true')
    args = parser.parse_args()
    sizes = [(390,844)] if args.quick else [(320,568),(375,667),(390,844),(430,932)]
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch(executable_path=args.executable)
        for size in sizes:
            check(browser, args.url, size)
        browser.close()
