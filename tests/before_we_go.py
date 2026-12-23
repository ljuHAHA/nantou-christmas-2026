"""Check the shared registration reminders, direct links and local-only checklist."""
import argparse
from io import BytesIO
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from entry_flow import before_gift_reminder, enter_handbook, unlock


def check(browser, url, screens):
    ctx = browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, reduced_motion='reduce',
                              ignore_https_errors=True, service_workers='block')
    page = ctx.new_page()
    before_gift_reminder(page)
    errors, requests = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.on('request', lambda req: requests.append(req.url) if '/assets/menus/' in req.url else None)
    page.goto(url)
    unlock(page)
    page.evaluate('document.fonts.ready')
    home = page.locator('#before-we-go')
    group = page.locator('#pack-items input[data-item^="register-"]')

    def capture(name, locator):
        if not screens:
            return
        from PIL import Image
        screens.mkdir(parents=True, exist_ok=True)
        if locator:
            locator.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        pixels = locator.screenshot() if locator else page.screenshot()
        Image.open(BytesIO(pixels)).convert('RGB').save(screens/(name+'.webp'),quality=90)

    expect(home.locator('li')).to_have_count(3)
    expect(home.locator('#notebook-status')).to_have_text('LINE 群組記事本將另行公布')
    expect(home.get_by_role('link',name='前往登記')).to_have_count(0)
    expect(group).to_have_count(3)
    assert not requests and not any(group.evaluate_all('nodes=>nodes.map(n=>n.checked)'))
    for width in [320,375,390,430,844,1200]:
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert home.locator('li').evaluate_all("""rows=>rows.every(row=>{
          const [text,action]=[...row.children].map(n=>n.getBoundingClientRect());
          return (text.right<=action.left+1 || text.bottom<=action.top+1) && action.height>=44;
        })""")
    page.set_viewport_size({'width':390,'height':844})
    capture('tasks',home)
    for key in ['lunch','pear']:
        trigger=home.locator('[data-menu="'+key+'"]')
        trigger.click()
        page.locator('#menu-page').evaluate('img=>img.decode()')
        capture(key,page.locator('#menu-reader'))
        if key=='lunch':
            page.locator('#menu-format').click()
            expect(page.locator('#menu-price-list')).to_contain_text('酢醬麵')
            expect(page.locator('#menu-price-list a')).to_have_attribute('href','tel:0975294007')
        else:
            # Replay a leftward touch gesture then the inverse. Zoomed gestures should pan only.
            def swipe(dx):
                page.locator('#menu-canvas').evaluate("""(el,dx)=>{
                  for (const [event,x] of [['touchstart',180],['touchend',180+dx]]) {
                    const t=new Event(event,{bubbles:true});
                    Object.assign(t,{touches:event==='touchstart'?[{clientX:x,clientY:120}]:[],
                                     changedTouches:[{clientX:x,clientY:120}]});el.dispatchEvent(t);
                  }
                }""",dx)
            swipe(-100)
            expect(page.locator('#menu-position')).to_have_text('2 / 11')
            page.locator('#menu-zoom').click()
            swipe(-100)
            expect(page.locator('#menu-position')).to_have_text('2 / 11')
            page.locator('#menu-zoom').click()
            swipe(120)
            expect(page.locator('#menu-position')).to_have_text('1 / 11')
        page.locator('#menu-close').click()
        expect(trigger).to_be_focused()
    page.locator('#tab-1').click()
    page.locator('#map-mode').click()
    home.get_by_role('link',name='查看車款及價格').click()
    expect(page.locator('#tab-0')).to_have_attribute('aria-selected','true')
    expect(page.locator('#list-mode')).to_have_attribute('aria-pressed','true')
    assert page.locator('#rental-guide').evaluate('d=>d.open')
    expect(page.locator('.bike-model:visible')).to_have_count(17)
    expect(page.locator('.rental-registration')).to_contain_text('屆時力葳會在 LINE 群組開記事本')
    expect(page.locator('#timeline .registration-caption')).to_have_count(2)
    expect(page.locator('.bike-pack-note')).to_contain_text('記得準備一個小背包唷')
    page.locator('#tab-1').click()
    expect(page.locator('#timeline .registration-caption')).to_have_count(1)
    assert not any(group.evaluate_all('nodes=>nodes.map(n=>n.checked)'))
    page.locator('#packing summary').click()
    expect(page.locator('.packing-registration-note')).to_contain_text('LINE 群組記事本將另行公布')
    page.locator('#pack-items h3',has_text='餐點與車款登記').evaluate(
        "el=>window.scrollBy({top:el.getBoundingClientRect().top-94,behavior:'instant'})")
    capture('checklist',None)
    group.first.check()
    page.reload()
    enter_handbook(page)
    expect(group.first).to_be_checked()
    page.locator('#member-search').fill('雅芳')
    page.locator('#member-search').press('Enter')
    expect(page.locator('#person-message')).to_contain_text('雅芳')
    expect(page.locator('#personal-card')).to_contain_text('小嫻的旅行卡')
    expect(group.first).to_be_checked()
    expect(page.locator('#gift-percent')).to_have_text('0%')
    assert not errors, errors
    ctx.close()
    print('Home and three direct links, 6 widths, menu swipe/zoom, registration isolation and reload OK')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',default='webkit')
    parser.add_argument('--executable')
    parser.add_argument('--screens',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch(executable_path=args.executable)
        check(browser,args.url,args.screens)
        browser.close()
