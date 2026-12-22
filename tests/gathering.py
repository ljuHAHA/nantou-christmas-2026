"""Exercise the invitation, reminder queue, Taipei clock and saved pickup selection."""
import argparse
from datetime import datetime
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from entry_flow import unlock


def start(browser, url, instant, reduced=True):
    ctx = browser.new_context(
        viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
        service_workers='block', timezone_id='America/Los_Angeles',
        reduced_motion='reduce' if reduced else 'no-preference')
    ctx.add_init_script("""
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});
        Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data.text}});
    """)
    page = ctx.new_page()
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.clock.install(time=datetime.fromisoformat('2026-12-' + instant + '+08:00'))
    page.goto(url)
    expect(page.locator('#gathering-dialog')).to_have_count(0)
    unlock(page, dismiss=False)
    page.evaluate('document.fonts.ready')
    return page, errors


def visible(page):
    dialog = page.locator('#gathering-dialog')
    expect(dialog).to_be_visible()
    expect(page.locator('dialog[open]')).to_have_count(1)
    return dialog


def main_flow(browser, url, screens):
    page, errors = start(browser, url, '16T10:00:00', False)
    dialog = visible(page)
    expect(dialog.locator('time')).to_have_text(['08:00', '08:15'])
    for text in ['你會準時到嗎？','集合地點：高雄福氣教會','集合！！','準時出發','拜託不要讓聖誕老人等你太久啦！','收到！我會準時到']:
        expect(dialog).to_contain_text(text)
    assert page.locator('.gather-head').evaluate('e=>getComputedStyle(e).animationName') == 'check-watch'
    for width, height in [(320,568),(375,667),(430,932),(568,320),(844,390),(1280,800),(390,844)]:
        page.set_viewport_size({'width': width, 'height': height})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert dialog.evaluate('''d => {
            const scroll=d.querySelector('.gather-scroll');
            const boxes=[...d.querySelectorAll('time, #gather-close, #gather-ok, #gather-title, #gather-nudge')];
            return scroll.scrollWidth <= scroll.clientWidth && scroll.scrollHeight <= scroll.clientHeight+1 &&
              boxes.every(el => {
                const b=el.getBoundingClientRect();
                return b.top>=0 && b.bottom<=innerHeight && b.left>=0 && b.right<=innerWidth &&
                    el.scrollWidth<=el.clientWidth+1;
              });
        }'''), (width, height)
        assert dialog.evaluate('''d=>parseFloat(getComputedStyle(d.querySelector('#gather-meet')).fontSize)>
            parseFloat(getComputedStyle(d.querySelector('#gather-depart')).fontSize)''')
        if screens and width in (320,390):
            screens.mkdir(exist_ok=True,parents=True)
            page.screenshot(path=screens/f'reminder-{width}.png',animations='disabled')
    stored = page.evaluate('JSON.stringify(localStorage)')
    page.locator('#gather-ok').click()
    expect(dialog).to_be_hidden()
    assert page.evaluate('JSON.stringify(localStorage)') == stored
    if screens:
        page.screenshot(path=screens/'meeting.png', animations='disabled')
    expect(page.locator('#timeline .stop-time').first).to_have_text('08:00')
    expect(page.locator('#timeline .stop-time').nth(1)).to_have_text('08:15')
    for target in ('itinerary','map','members','top'):
        page.locator(f'#bottom-nav a[href="#{target}"]').click()
        page.wait_for_function('(target)=>location.hash==="#"+target', arg=target)
        expect(dialog).to_be_hidden()
        if target == 'map':
            church = page.locator('.waypoint-button').first
            expect(church).to_contain_text('08:00 集合 / 08:15 出發')
            expect(page.locator('.leaflet-marker-icon[title*="高雄福氣教會"]')).to_have_count(1)
            church.click()
            popup = page.locator('.leaflet-popup-content')
            for text in ['08:00','08:15','高雄福氣教會集合','高雄福氣教會準時出發']:
                expect(popup).to_contain_text(text)
    page.reload()
    visible(page)
    page.locator('#gather-close').click()
    expect(dialog).to_be_hidden()
    expect(page.locator('#handbook')).to_be_visible()
    assert not errors, errors
    page.context.close()
    print('PIN, 7 viewports, confirmation, storage, navigation, mapped times, reload and close OK',flush=True)


def pickups(browser, url, screens):
    page, errors = start(browser, url, '18T12:00:00')
    visible(page)
    page.locator('#gather-close').click()
    station = '斗六火車站 東出口－民生路'
    location_url = 'https://www.google.com/maps/search/?api=1&query=斗六火車站+東出口+民生路'
    note = '請於東出口等候，實際抵達時間依當日路況及群組通知為準。'
    drivers = {'柏致':'哲宇、德琳', '孟穎':'昱均、以勒'}
    for name, driver in [('哲宇','柏致'),('德琳','柏致'),('昱均','孟穎'),('以勒','孟穎'),('柏致',None),('孟穎',None),('雅芳',None)]:
        search = page.locator('#member-search')
        search.fill(name)
        search.press('Enter')
        page.reload()
        dialog = visible(page)
        expected = [station,driver,'10:00 左右'] if driver else ['高雄福氣教會','08:00','08:15']
        def check(text):
            text = ' '.join(text.split())
            assert all(t in text for t in expected), (name, text)
            if driver:
                assert all(t not in text for t in ['高雄福氣教會','08:00','08:15']), name
        check(dialog.inner_text())
        if driver:
            for text in ['你會準時到嗎？', '10:00 左右來接你囉！', '侯～～～不要跑錯出口喔！', '我知道啦！']:
                expect(dialog).to_contain_text(text)
            expect(dialog.locator('.gather-station-sign text')).to_have_text('東出口')
            expect(dialog.locator('.gather-station-sign')).to_be_visible()
            expect(dialog.locator('.alarm-short')).to_have_attribute('transform','rotate(300 -5 79)')
        if name == '昱均':
            page.evaluate('document.fonts.ready')
            for w,h in [(320,568),(375,667),(430,932),(568,320),(844,390),(1280,800),(390,844)]:
                page.set_viewport_size({'width':w,'height':h})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), w
                assert dialog.evaluate('''d => {
                    const scroll=d.querySelector('.gather-scroll');
                    return scroll.scrollWidth <= scroll.clientWidth && scroll.scrollHeight <= scroll.clientHeight+1 &&
                        [...d.querySelectorAll('#gather-close,#gather-ok,#gather-site,#gather-pickup')].every(e=>{
                          const b=e.getBoundingClientRect();
                          return b.top>=0 && b.bottom<=innerHeight && e.scrollWidth<=e.clientWidth+1;
                        });
                }'''), (w,h)
            if screens:
                page.screenshot(path=screens/'station.png')
        assert page.locator('.gather-head').evaluate('e=>getComputedStyle(e).animationName') == 'none'
        page.locator('#gather-ok').click()
        expect(dialog).to_be_hidden()
        check(page.locator('.ticket').inner_text())
        card = page.locator('#personal-card')
        check(card.inner_text())
        assert page.locator('#meet-map').get_attribute('href') == card.locator('.map-link').first.get_attribute('href')
        card.get_by_text('複製我的旅行資訊',exact=True).click()
        card.get_by_text('分享',exact=True).click()
        check(page.evaluate('window.copied'))
        assert page.evaluate('window.copied===window.shared')
        if driver or name in drivers:
            for text in [station, '10:00 左右', note, drivers.get(name,driver)]:
                expect(card).to_contain_text(text)
                assert text in page.evaluate('window.shared'), (name, text)
            assert location_url in page.evaluate('window.shared')
            assert location_url in card.locator('a').evaluate_all("links=>links.map(a=>a.getAttribute('href'))")
            if driver:
                expect(page.locator('#meet-map')).to_have_attribute('href',location_url)
                assert not any(other in page.evaluate('window.shared') for other in ['哲宇','德琳','昱均','以勒'] if other != name)
        if name == '柏致':
            expect(card).to_contain_text('交接時間')
    assert not errors, errors
    page.context.close()
    print('Four station pickups, two pickup drivers, regular passenger, copy, share, reduced motion OK',flush=True)


def station_cutoff(browser, url):
    page, errors = start(browser, url, '25T08:05:00')
    visible(page)
    page.evaluate("localRecords.set('selected','哲宇')")
    page.reload()
    dialog = visible(page)
    expect(dialog).to_contain_text('10:00 左右來接你囉！')
    expect(page.locator('#group-times')).to_be_hidden()
    assert '高雄福氣教會' not in page.locator('.ticket').inner_text()
    expect(page.locator('#upcoming-summary')).to_be_hidden()
    branch = page.locator('#timeline .pickup-summary')
    for text in ['柏致車接哲宇、德琳','孟穎車接昱均、以勒','預計 10:00 左右','斗六火車站 東出口－民生路']:
        expect(branch).to_contain_text(text)
    page.clock.fast_forward(11*60000)
    visible(page)
    page.locator('#gather-close').click()
    expect(dialog).to_be_hidden()
    expect(page.locator('#gift-dialog')).to_be_visible()
    page.locator('#gift-dialog .dialog-x').click()
    page.reload()
    visible(page)
    page.clock.fast_forward(103*60000)
    visible(page)
    page.clock.fast_forward(60000)
    expect(dialog).to_be_hidden()
    page.reload()
    expect(page.locator('#handbook')).to_be_visible()
    expect(dialog).to_be_hidden()
    expect(page.locator('#personal-card')).to_contain_text('斗六火車站 東出口－民生路')
    expect(page.locator('#personal-card')).to_contain_text('10:00 左右')
    assert not errors, errors
    page.context.close()
    print('Station reminder through departure, X, reload, Taipei 10:00 expiry and persistent pickup info OK',flush=True)


def cutoff(browser, url):
    page, errors = start(browser, url, '25T07:59:00')
    dialog = visible(page)
    gift = page.locator('#gift-dialog')
    expect(gift).to_be_hidden()
    page.locator('#gather-close').click()
    expect(gift).to_be_visible()
    expect(dialog).to_be_hidden()
    gift.locator('.dialog-x').click()
    page.reload()
    visible(page)
    expect(page.locator('#phase-label')).to_contain_text('集合')
    expect(page.locator('#count-units')).to_be_visible()
    seconds = page.locator('#count-units b').all_inner_texts()
    assert 0 < sum(int(n)*s for n,s in zip(seconds, [86400,3600,60,1])) <= 60
    page.clock.fast_forward(61000)
    expect(page.locator('#count-units')).to_be_hidden()
    expect(page.locator('#upcoming-summary')).to_contain_text('團體行程')
    expect(page.locator('#upcoming-summary')).to_contain_text('08:00 高雄福氣教會集合')
    nav = page.locator('#upcoming-summary a',has_text='教會集合地點導航')
    expect(nav).to_have_attribute('href',page.locator('#meet-map').get_attribute('href'))
    expect(page.locator('#timeline .is-next')).to_contain_text('準時出發')
    expect(dialog).to_be_visible()
    page.clock.fast_forward(15*60000)
    expect(dialog).to_be_hidden()
    expect(page.locator('dialog[open]')).to_have_count(0)
    expect(page.locator('#count-units')).to_be_hidden()
    expect(page.locator('#timeline .is-current')).to_contain_text('準時出發')
    expect(page.locator('#timeline .is-next')).to_contain_text('素萍小吃')
    page.reload()
    expect(page.locator('#handbook')).to_be_visible()
    expect(dialog).to_be_hidden()
    assert not errors, errors
    page.context.close()
    print('Gift queue, 08:00 countdown target, 08:15 expiry of open dialog and post-departure reload OK',flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',choices=['chromium','webkit'],default='chromium')
    parser.add_argument('--executable')
    parser.add_argument('--screens',type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch(executable_path=args.executable)
        main_flow(browser,args.url,args.screens)
        pickups(browser,args.url,args.screens)
        cutoff(browser,args.url)
        station_cutoff(browser,args.url)
        browser.close()
