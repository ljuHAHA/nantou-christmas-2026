"""Exercise published itineraries, photo viewing and car assignments through the UI."""
import argparse
from pathlib import Path
from io import BytesIO
from playwright.sync_api import sync_playwright, expect
from entry_flow import fixture_member, before_gift_reminder, unlock

def verify(browser, url, output=None):
    ctx = browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True,
                              service_workers='block', reduced_motion='reduce', ignore_https_errors=True)
    ctx.add_init_script("""
        Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text=>{window.copiedInfo=text}}});
        Object.defineProperty(navigator, 'share', {value:async data=>{window.sharedInfo=data.text}});
    """)
    p = ctx.new_page()
    before_gift_reminder(p)
    errors = []
    p.on('pageerror',lambda error: errors.append(str(error)))
    p.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    p.goto(url)
    unlock(p)
    p.evaluate('document.fonts.ready')
    def shot(name, loc):
        if output:
            from PIL import Image
            output.mkdir(parents=True,exist_ok=True)
            pixels = loc.screenshot() if loc else p.screenshot()
            Image.open(BytesIO(pixels)).convert('RGB').save(output/(name+'.webp'),quality=91,method=5)
    def fits():
        assert p.evaluate('document.documentElement.scrollWidth===innerWidth')
    def close_photo():
        p.locator('#photo-close').click()
        expect(p.locator('#guide-photo')).not_to_be_visible()
    def photograph(link):
        link.click()
        p.locator('#photo-full').evaluate('img=>img.decode()')
        expect(p.locator('#guide-photo')).to_be_visible()
        fits()
    assert not p.locator('.poster-wish').count()
    shot('cover',p.locator('.poster'))
    expect(p.locator('#timeline>li')).to_have_count(8)
    guide=p.locator('.rental-guide')
    assert not guide.evaluate('e=>e.open')
    guide.locator(':scope>summary').click()
    expect(guide).to_contain_text('從水社店出發環湖')
    expect(guide.locator('a',has_text='租車地點導航')).to_have_attribute('href','https://maps.app.goo.gl/mb5nEWLnYFTgHMV58?g_st=il')
    shot('rental',guide)
    guide.get_by_text('文字價目表',exact=True).click()
    table=guide.locator('table')
    expect(table.locator('tbody td:last-child')).to_have_text(
        ['NT$200']*5+['NT$350']*4+['NT$500']+['NT$700']*7)
    shot('prices',table)
    guide.get_by_text('文字價目表',exact=True).click()
    photograph(guide.get_by_role('link',name='查看完整租車價目表'));close_photo()
    expect(guide.locator('.bike-model')).to_have_count(17)
    photograph(guide.locator('.bike-model a').first)
    expect(p.locator('#photo-full')).to_have_attribute('alt','電輔登山自行車')
    close_photo()
    guide.get_by_text('查看環湖導覽圖',exact=True).click()
    photograph(guide.locator('[data-photo="日月潭環湖導覽圖"]'))
    shot('cycling-map',p.locator('#guide-photo'))
    p.locator('#photo-zoom').click()
    assert p.locator('.photo-viewport').evaluate('e=>e.scrollWidth>e.clientWidth')
    close_photo()
    p.locator('#tab-1').click(); expect(p.locator('#timeline>li')).to_have_count(8)
    expect(p.locator('#timeline .range-end')).to_have_text('至 12:50')
    expect(p.locator('#timeline>li').last).to_contain_text('嘉駿車先送組員至高鐵台中站')
    craft=p.locator('.craft-card')
    expect(craft).to_contain_text('12/26（六） 12:50')
    expect(craft).to_contain_text('只要自己生的都很可愛！')
    expect(craft.get_by_text('觀看手作影片')).to_have_attribute('href','https://www.instagram.com/reel/DgbxEVrxyio/?dmpr=MXUzZjloa2JhbXBjaw==')
    expect(craft.get_by_text('手作教室導航')).to_have_attribute('href','https://maps.app.goo.gl/56uV7WQkdVV3ZZB46?g_st=ic')
    expect(p.locator('.dinner-menu a',has_text='梨子咖啡官方網站')).to_have_attribute('href','https://www.pearcafe.com.tw')
    canvas=craft.locator('.guide-photo img');canvas.scroll_into_view_if_needed();canvas.evaluate('img=>img.decode()')
    size=canvas.bounding_box()
    assert abs(size['width']/size['height']-754/798)<.002
    shot('craft',craft)
    photograph(craft.locator('[data-photo]'));close_photo()
    parking=p.locator('#parking-guide');parking.locator('>summary').click()
    for item in parking.locator('.guide-fold>summary').all():item.click()
    assert parking.locator('.guide-fold a').count()==4
    shot('parking',parking)
    for width in (320,375,390,393,430,768,1200):
        p.set_viewport_size({'width':width,'height':844});fits()
        for box in [canvas,craft.locator('.map-link').first,parking.locator('a').first]:
            bounds=box.bounding_box()
            assert bounds['x']>=0 and bounds['x']+bounds['width']<=width+1
    p.set_viewport_size({'width':390,'height':844})
    shot('verse',p.locator('.blessing'))
    p.locator('#lookup-rides').click();expect(p.locator('#member-list>li')).to_have_count(5)
    expect(p.locator('#ride-totals strong')).to_have_text(['5','5','15','20'])
    p.locator('[data-direction=returnRides]').click();expect(p.locator('#member-list>li')).to_have_count(5)
    expect(p.locator('#return-flows .flow-count')).to_have_text(['3 人','2 人','15 人'])
    expect(p.locator('#member-list .station-card').filter(has_text='高鐵台中站接送')).to_have_count(2)
    expect(p.locator('#member-list .station-card').filter(has_text='負責司機：長樂')).to_contain_text('長樂、千瑜、怡約')
    shot('station',p.locator('#member-list .station-card').filter(has_text='負責司機：嘉駿'))
    groups=p.evaluate('memberAssignments')
    people=[n for room in groups['rooms'] for n in room['guests']]
    for name in people:
        field=p.locator('#member-search');field.fill(name);field.press('Enter')
        expect(p.locator('#person-message')).to_contain_text(name)
        fixture_member(p,name)
        card=p.locator('#personal-card')
        outbound=next(r for r in groups['rides'] if name in [r['driver'],*r['passengers']])
        afternoon=next(r for r in groups['afterLunchRides'] if name in [r['driver'],*r['passengers']])
        returning=next((r for r in groups['returnRides'] if name in [r['driver'],*r['passengers']]),None)
        for label,ride in [('去程',outbound),('午餐後',afternoon),('回程',returning)]:
            expect(card.get_by_text(label,exact=True).locator('+dd')).to_contain_text(ride['driver']+'車')
        assert card.locator('.lunch-route').count()==int(name in ['鎬宇','以勒'])
        assert card.locator('.pickup-note').count()==int(returning['driver']!=afternoon['driver'])
        if name in ['宗育','雅芳']:
            expect(card).to_contain_text('直接前往素萍小吃店，不經斗六火車站')
        if name in ['鎬宇','以勒']:
            expect(card).to_contain_text('換至宗育車')
            card.get_by_text('複製我的旅行資訊',exact=True).click()
            card.get_by_text('分享',exact=True).click()
            text = p.evaluate('window.copiedInfo')
            assert text == p.evaluate('window.sharedInfo')
            assert '午餐後：換至宗育車' in text and '回程：宗育車' in text
            if name=='以勒':
                assert '10:00 左右' in text and '東出口－民生路' in text and '高鐵' not in text
            else:
                assert '交接時間待確認' in text and '斗六' not in text
        if name in ['哲宇','德琳','昱均']:expect(card).to_contain_text('於高鐵台中站下車')
        if name=='昱均':
            card.get_by_text('複製我的旅行資訊',exact=True).click()
            card.get_by_text('分享',exact=True).click()
            copied = p.evaluate('window.copiedInfo')
            assert p.evaluate('window.sharedInfo') == copied
            assert all(word in copied for word in ['孟穎車','嘉駿車','別上錯車','於高鐵台中站下車'])
            assert not any(word in copied for word in ['鎬宇','哲宇','德琳'])
        if name=='長樂':expect(card).to_contain_text('你是回程司機')
    p.locator('#fuel>summary').click()
    picker=p.locator('#fuel-car')
    expect(picker.locator('optgroup option')).to_have_count(15)
    picker.select_option(label='12/25 去程・午餐前 · 宗育車（2 人）')
    expect(p.locator('[name=people]')).to_have_value('2')
    picker.select_option(label='12/25 去程・午餐後 · 宗育車（4 人）')
    expect(p.locator('[name=people]')).to_have_value('4')
    picker.select_option(label='12/26 回程 · 嘉駿車（5 人）')
    expect(p.locator('[name=people]')).to_have_value('5')
    p.locator('[name=people]').fill('4');p.locator('[name=oil]').fill('200')
    expect(p.locator('#fuel-result')).to_contain_text('NT$50.00')
    assert not errors,errors
    ctx.close()
    print('Photo source, zoom, 17 priced models, 4 parking entries, directions, 20 cards, HSR and manual fuel split OK')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('url');parser.add_argument('--engine',default='chromium');parser.add_argument('--executable');parser.add_argument('--screens',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        b=getattr(pw,args.engine).launch(executable_path=args.executable)
        verify(b,args.url,args.screens);b.close()
