"""Browser regression for the Dec 6 itinerary, personal mission and route gaps."""
import argparse
from entry_flow import fixture_member, before_gift_reminder, enter_handbook, unlock
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('url')
parser.add_argument('--engine', default='chromium')
parser.add_argument('--executable')
parser.add_argument('--screens', type=Path)
args = parser.parse_args()


def assert_layout(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal overflow'
    for node in page.locator('.stop-title,.stop-time,.secrecy b,#gift-tasks label').all():
        if node.is_visible():
            assert node.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), node.text_content()


def shot(page, name, target):
    if not args.screens:
        return
    args.screens.mkdir(parents=True, exist_ok=True)
    page.locator(target).evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    page.screenshot(path=str(args.screens / (name + '.png')))


def check_pages(browser):
    sizes = [(320,568),(360,740),(375,667),(390,844),(430,932),(1200,900)]
    for width, height in sizes:
        ctx = browser.new_context(viewport={'width':width,'height':height}, is_mobile=width<800,
            has_touch=width<800, service_workers='block', ignore_https_errors=True, timezone_id='America/Los_Angeles')
        p=ctx.new_page()
        before_gift_reminder(p)
        errors=[]
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
        p.goto(args.url)
        unlock(p)
        assert p.locator('#timeline > li').count()==8
        assert '車埕' not in p.locator('#timeline').inner_text()
        assert p.locator('#timeline .stop-time').all_text_contents()[:2] == ['08:00', '08:15']
        assert p.locator('#timeline .stop-time').nth(3).text_content() == '13:00'
        assert '19:00' in p.locator('#timeline .stop-time').nth(5).text_content()
        hotel_link = p.locator('#timeline > li').nth(4).locator('.map-link').get_attribute('href')
        for row, period in zip(p.locator('#timeline > li').all()[-2:], ['晚餐後', '晚間']):
            link = row.locator('.map-link')
            assert row.locator('.stop-time').inner_text() == period
            assert link.inner_text() == '活動地點：四蒔旅宿' and link.get_attribute('href') == hotel_link
            assert link.locator('use[href="#i-pin"]').count() == 1
        facts = p.locator('#gift-event')
        assert facts.locator('dt').all_text_contents() == ['活動日期','活動時間','活動地點']
        assert facts.locator('dd').all_text_contents() == ['12/25（五）','晚餐後','四蒔旅宿']
        rows = [value.bounding_box() for value in facts.locator('dd').all()]
        assert all(a['y'] + a['height'] <= b['y'] for a,b in zip(rows, rows[1:]))
        assert facts.locator('dt use').evaluate_all("nodes => nodes.map(n=>n.getAttribute('href'))") == ['#i-cal','#i-clock','#i-pin']
        rules = ['禮物金額：NT$500 以上。','須為全新品、非贈品。','主題不限，盡情發揮創意！']
        gift_stop = p.locator('#timeline .stop').filter(has=p.locator('.tone-gift'))
        gift_stop.locator('summary').click()
        for section in ['#christmas', '.reminder-grid', '#timeline']:
            assert p.locator(section + ' .gift-rules li').all_text_contents() == rules
            assert p.locator(section + ' .gift-budget').is_visible()
        gift_stop.locator('summary').click()
        assert p.locator('#gift-care').inner_text() == '請大家用心準備喔！'
        verse = p.locator('#christmas .gift-verse')
        assert verse.get_attribute('lang') == 'en'
        assert verse.locator('span').all_text_contents() == ['Give with joy,','Receive with love!']
        assert verse.evaluate("el=>getComputedStyle(el).textAlign==='center' && el.children[0].offsetTop<el.children[1].offsetTop")
        assert p.locator('#dinner-rule span').all_text_contents() == ['12/26（六） 18:00','梨子咖啡 崇德店','每人低消 NT$500。']
        assert p.locator('#christmas .comic-bubble').inner_text() == '噓～～～'
        assert p.locator('#christmas .secrecy').inner_text().splitlines() == ['禮物千萬要包好','不要被別人發現！！','把驚喜留到交換禮物的那一刻！']

        assert p.locator('.bike-insert img').first.get_attribute('alt')=='向山自行車道風景'
        p.locator('.bike-insert').scroll_into_view_if_needed()
        p.wait_for_function("document.querySelector('.bike-insert img')?.naturalWidth>0")
        assert_layout(p)
        countdown=p.locator('#count-units')
        assert countdown.evaluate("""e=>[...e.children].every(cell=>[...cell.children].every(n=>{
          const b=cell.getBoundingClientRect(),r=n.getBoundingClientRect();return r.left>=b.left-1 && r.right<=b.right+1}))""")
        if width==390:
            shot(p,'gift-home-390','#christmas')
            shot(p,'cycling-390','.bike-insert')
        p.locator('#tab-1').click()
        assert p.locator('#timeline > li').count()==8
        assert '九族' not in p.locator('#timeline').inner_text()
        assert '胖胖的、瘦瘦的、歪歪的，' in p.locator('.craft-detail').inner_text()
        assert '每人低消 NT$500' in p.locator('#timeline').inner_text()
        assert '20:00' in p.locator('#timeline > li').last.inner_text()
        assert_layout(p)
        if width==390:
            shot(p,'carving-390','.craft-card')
        assert p.locator('#tab-1').get_attribute('aria-selected')=='true'
        assert p.locator('.park-actor').count()>0
        p.locator('#park-motion').click()
        assert p.locator('.secret-box').first.evaluate("e=>getComputedStyle(e).animationPlayState")=='paused'
        assert not errors,errors
        ctx.close()
        print(args.engine,width,'schedule, scene, countdown, layout & console OK',flush=True)


def check_mission(browser):
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,
        reduced_motion='reduce',service_workers='block',ignore_https_errors=True,timezone_id='America/Los_Angeles')
    p=ctx.new_page()
    p.clock.install(time=datetime.fromisoformat('2026-12-22T00:01:00+08:00'))
    p.goto(args.url)
    p.evaluate("""localStorage.setItem('nantou.travel.v1.packing.小嫻',JSON.stringify({checked:['gift','brush','item-legacy'],custom:[{id:'item-legacy',label:'我的眼鏡'}]}))""")
    assert p.locator('#gift-dialog').count()==0
    unlock(p)
    dialog=p.locator('#gift-dialog')
    dialog.wait_for()
    if args.screens: shot(p,'reminder-390','#gift-dialog')
    dialog.locator('[value=mission]').click()
    p.locator('#gift-mission[open]').wait_for()
    assert p.locator('#gift-percent').text_content()=='33%'
    assert p.locator('#gift-ready').is_checked() and not p.locator('#gift-wrap').is_checked()
    assert p.locator('[data-item=item-legacy]').is_checked()
    p.locator('#gift-wrap').check()
    assert p.locator('#gift-percent').text_content()=='67%' and p.locator('[data-item=gift-wrap]').is_checked()
    p.reload();enter_handbook(p)
    assert not dialog.is_visible()
    p.locator('#packing summary').click()
    p.locator('[data-item=gift-bag]').check()
    assert p.locator('#gift-percent').text_content()=='100%' and '任務完成' in p.locator('#mission-message').text_content()
    p.clock.fast_forward(86400000);p.reload();enter_handbook(p)
    assert not dialog.is_visible()
    p.locator('#member-search').fill('長樂');p.locator('#member-search').press('Enter')
    assert p.locator('#gift-percent').text_content()=='100%'
    fixture_member(p,'長樂')
    assert p.locator('#gift-percent').text_content()=='0%'
    dialog.locator('button[autofocus]').click()
    p.reload();enter_handbook(p)
    assert not dialog.is_visible()
    p.clock.fast_forward(86400000);p.reload();enter_handbook(p)
    dialog.wait_for()
    p.keyboard.press('Escape');assert not dialog.is_visible()
    assert p.locator('.scene-blink').first.evaluate('e=>getComputedStyle(e).animationName')=='none'
    assert p.locator('#gift-percent').text_content()=='0%'
    ctx.close();print(args.engine,'PIN-trigger, daily/Taipei cutoff, checklist migration, member isolation & reduced motion OK',flush=True)


def check_map(browser):
    ctx=browser.new_context(viewport={'width':375,'height':700},service_workers='block',ignore_https_errors=True)
    p=ctx.new_page()
    p.clock.install(time=datetime.fromisoformat('2026-12-25T19:30:00+08:00'))
    requests=[]
    p.on('request',lambda req: requests.append(req.url) if 'router.project-osrm' in req.url else None)
    p.goto(args.url+'#map');unlock(p)
    p.locator('#map-guide .waypoint-button').first.wait_for()
    assert p.locator('#map-guide .waypoint-button').count()==6
    assert p.locator('.leaflet-marker-icon').count()==6
    assert p.locator('.leaflet-marker-icon[title*="四蒔旅宿"]').count()==1
    day_guide = p.locator('#map-guide')
    assert all(text in day_guide.inner_text() for text in ['柏致車接哲宇、德琳','孟穎車接昱均、以勒'])
    assert '宗育車載雅芳直接前往素萍小吃店，不經斗六火車站' in day_guide.inner_text()
    assert '午餐後換車：鎬宇換至宗育車、以勒換至宗育車' in day_guide.inner_text()
    station_pin = p.locator('.leaflet-marker-icon[title*=斗六火車站]')
    assert station_pin.count() == 1
    station_pin.dispatch_event('click')
    for panel in [day_guide.locator('.station-card'), p.locator('.place-popup')]:
        assert all(s in panel.inner_text() for s in [
            '斗六火車站 東出口－民生路', '預計 10:00 左右', '柏致車接哲宇、德琳', '孟穎車接昱均、以勒',
            '請於東出口等候，實際抵達時間依當日路況及群組通知為準。'])
        assert '待確認' not in panel.locator('.pickup-details').inner_text()
        assert panel.locator('a').first.get_attribute('href').endswith('query=斗六火車站+東出口+民生路')
    p.locator('.leaflet-popup-close-button').click()
    p.locator('.place-popup').wait_for(state='detached')
    assert '未指定定位的行程' not in day_guide.inner_text()
    assert '自行車實際路線與里程依當日安排。' in day_guide.inner_text()
    assert '交通安排待確認' not in day_guide.inner_text()
    p.locator('#map-next').click()
    popup = p.locator('.place-popup')
    assert '17:30' in popup.inner_text() and '晚餐後返回四蒔旅宿' in popup.inner_text()
    assert '聖誕交換禮物' in popup.inner_text() and '精心時刻分享' in popup.inner_text()
    home = p.locator('#upcoming-summary')
    assert '晚餐後 聖誕交換禮物' in ' '.join(home.inner_text().split()) and '活動地點：四蒔旅宿' in home.inner_text()
    assert home.get_by_text('Google Maps 導航',exact=True).get_attribute('href') == popup.locator('.place-nav').get_attribute('href')
    p.locator('.leaflet-popup-close-button').click()
    p.locator('.place-popup').wait_for(state='detached')
    p.locator('#map-scopes button').nth(1).click()
    assert p.locator('#map-guide .waypoint-button').count()==4
    assert all(text in day_guide.inner_text() for text in ['嘉駿車送昱均','長樂車送哲宇、德琳','長樂車送站後開至高雄福氣教會'])
    assert p.locator('.leaflet-marker-icon[title*=高鐵台中站]').count()==1
    assert '已確認汽車路段 3 段' in p.locator('.transport-summary').inner_text()
    p.wait_for_function("document.querySelector('.transport-summary').textContent.includes('已納入 3 段')",timeout=20000)
    p.wait_for_function("document.querySelector('#map-guide .station-card .leg-stat').textContent.includes('公里')",timeout=20000)
    assert p.locator('#map-guide .map-day>.road-legs>li').count()==3
    assert p.locator('#map-guide .station-card .road-legs>li').count()==2
    station = p.locator('#map-guide .station-card')
    legs = station.locator('.road-legs').last.bounding_box()
    navigation = station.get_by_role('link', name='高鐵台中站導航').bounding_box()
    assert 12 <= navigation['y'] - (legs['y'] + legs['height']) <= 16
    p.locator('.waypoint-button').last.click()
    assert 'Ky1RFCyMcwF39EzK8' in p.locator('.place-nav').get_attribute('href')
    p.locator('#map-scopes button').last.click()
    assert p.locator('.leaflet-marker-icon').count()==13
    p.locator('#map-scopes button').first.click()
    p.wait_for_function("document.querySelector('.transport-summary').textContent.includes('已納入 5 段')",timeout=20000)
    assert len(requests)==len(set(requests))
    expected = p.evaluate('''async () => {
        const routes = await Promise.all(travelSections(dayStops(0)).map(part => getRoad(part.stops)));
        const legs = routes.flatMap(route => route.legs);
        return [legText(legs.at(-1)), formatDistance(legs.reduce((n,l)=>n+l.distance,0)),
                formatDuration(legs.reduce((n,l)=>n+l.duration,0)/60)];
    }''')
    assert p.locator('.map-day > .road-legs .leg-name').last.inner_text() == '131多肉花園餐廳 → 四蒔旅宿'
    assert p.locator('.map-day > .road-legs .leg-stat').last.inner_text() == expected[0]
    summary = p.locator('.transport-summary')
    assert all(label in summary.inner_text() for label in ['已確認汽車路段 5 段', *expected[1:]])
    return_url = p.evaluate('''() => [trip.places.dinner, trip.places.hotel]
        .map(place => [...place.coords].reverse().join(',')).join(';')''')
    def no_return(url):
        return ('/route/v1/driving/' + return_url + '?') in url
    p.route(no_return,lambda r:r.fulfill(json={'code':'NoRoute'}))
    p.reload();p.locator('#road-note').wait_for()
    p.wait_for_function("document.querySelector('.transport-summary').textContent.includes('已納入 4 段')")
    assert '已確認汽車路段 5 段' in summary.inner_text()
    assert '距離待確認｜車程待確認' in p.locator('.map-day > .road-legs .leg-stat').last.inner_text()
    p.unroute(no_return)
    p.get_by_role('button',name='重新查詢道路').click()
    p.wait_for_function("document.querySelector('.transport-summary').textContent.includes('已納入 5 段')")
    p.route('**/router.project-osrm.org/**',lambda r:r.fulfill(status=503,body='unavailable'))
    p.reload();p.locator('#road-note').wait_for()
    assert '距離待確認' in p.locator('.map-day > .road-legs').inner_text()
    p.locator('#list-mode').click()
    assert p.locator('#timeline .stop-card > .map-link').count()==8
    ctx.close();print(args.engine,'day 1 / day 2 / full map, navigation, real OSRM and forced road failure OK',flush=True)


with sync_playwright() as pw:
    b=getattr(pw,args.engine).launch(executable_path=args.executable)
    check_pages(b);check_mission(b);check_map(b)
    b.close()
