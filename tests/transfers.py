"""Verify the three ride stages, room lookup and personal handoffs at mobile widths."""
import argparse
from io import BytesIO
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from entry_flow import before_gift_reminder, enter_handbook, unlock


def check(browser, url, directory):
    ctx = browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, reduced_motion='reduce',
                              service_workers='block', ignore_https_errors=True)
    p = ctx.new_page()
    before_gift_reminder(p)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    p.goto(url)
    unlock(p)
    p.evaluate('document.fonts.ready')

    def shot(name, loc):
        if not directory:
            return
        from PIL import Image
        directory.mkdir(parents=True, exist_ok=True)
        # Allow the whole card to fit between the sticky tabs and bottom navigation.
        size = loc.bounding_box()
        p.set_viewport_size({'width':390, 'height':max(844, round(size['height']) + 200)})
        loc.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        Image.open(BytesIO(loc.screenshot())).convert('RGB').save(directory/(name+'.webp'), quality=90)
        p.set_viewport_size({'width':390, 'height':844})

    search = p.locator('#member-search')
    search.fill('芳')
    p.get_by_role('button', name='雅芳', exact=True).click()
    card = p.locator('#personal-card')
    expect(card).to_contain_text('雅芳的旅行卡')
    p.reload()
    enter_handbook(p)
    expect(card).to_contain_text('雅芳的旅行卡')
    roommates = ['佳淯','霈洵','若茵','雅芳']
    for name,filename in zip(roommates, ['jiayu','peixun','ruoyin','yafang']):
        search.fill(name)
        search.press('Enter')
        expect(card).to_contain_text('3-3 四人房')
        expect(card.locator('dt', has_text='室友').locator('+dd')).to_have_text('、'.join(n for n in roommates if n != name))
        shot(filename,card)
    expect(card).to_contain_text('宗育車')
    expect(card.locator('.pickup-note')).to_have_count(0)
    p.locator('#lookup-rooms').click()
    room = p.locator('#member-list>li.is-mine')
    expect(room).to_contain_text('3-3')
    expect(room).to_contain_text('、'.join(roommates))
    expect(room).to_contain_text('入住 4 人')
    shot('room',room)

    p.locator('#lookup-rides').click()
    for text in ['斗六火車站 東出口－民生路', '預計 10:00 左右 · 接人 4 人']:
        expect(p.locator('#pickup-total')).to_contain_text(text)
    expect(p.locator('.pickup-tag')).to_have_text(['斗六接人']*2)
    expect(p.locator('.boarding-tag')).to_have_count(4)
    assert p.locator('.boarding-tag').evaluate_all('tags=>tags.map(tag=>tag.parentElement.firstChild.data)') == ['哲宇','德琳','昱均','以勒']
    expect(p.locator('#member-list .direct-route')).to_contain_text('宗育車載雅芳直接前往素萍小吃店，不經斗六火車站')
    for name,people in [('柏致','哲宇、德琳'),('孟穎','昱均、以勒')]:
        car = p.locator('.member-card').filter(has=p.locator('h3',has_text=name))
        expect(car.locator('.station-card')).to_contain_text('車站上車：'+people)
        for text in ['預計 10:00 左右', '斗六火車站 東出口－民生路', '請於東出口等候，實際抵達時間依當日路況及群組通知為準。']:
            expect(car.locator('.station-card')).to_contain_text(text)
        expect(car.locator('.station-card a')).to_have_attribute('href','https://www.google.com/maps/search/?api=1&query=斗六火車站+東出口+民生路')
    p.locator('[data-direction=afterLunchRides]').click()
    expect(p.locator('#pickup-total')).to_be_hidden()
    expect(p.locator('#member-list .station-card')).to_have_count(0)
    expect(p.locator('#member-list .allocation-detail')).to_have_text(['含司機共 4 人']*5)
    expect(p.locator('#lunch-moves li')).to_have_text(['鎬宇柏致車→宗育車','以勒孟穎車→宗育車'])
    p.locator('[data-direction=returnRides]').click()
    expect(p.locator('#lunch-changes')).to_be_hidden()
    expect(p.locator('#pickup-total')).to_be_hidden()
    for name,people in [('嘉駿','昱均'),('長樂','哲宇、德琳')]:
        car = p.locator('.member-card').filter(has=p.locator('h3',has_text=name))
        expect(car.locator('.station-card')).to_contain_text('高鐵下車：'+people)
        expect(car.locator('.station-card a')).to_have_attribute('href','https://www.google.com/maps/search/?api=1&query=高鐵台中站')
    loan = p.locator('#vehicle-loan')
    loan.locator('summary').click()
    expect(loan).to_contain_text('鎬宇至宗育家取車')
    expect(loan).to_contain_text('鎬宇將車開回宗育家歸還')
    expect(loan.locator('a')).to_have_count(0)
    shot('handoff',loan)
    for name,filename in [('鎬宇','haoyu'),('長樂','changle'),('柏致','bozhi'),('宗育','zongyu'),('昱均','yujun'),('嘉駿','jiajun'),('孟穎','mengying'),('哲宇','zheyu'),('德琳','delin')]:
        search.fill(name)
        search.press('Enter')
        if name in ('鎬宇','長樂','柏致','宗育'):
            expect(card).to_contain_text('交接時間')
        else:
            expect(card).not_to_contain_text('交接時間')
        if name in ('宗育','鎬宇'):
            expect(card).not_to_contain_text('高鐵台中站')
            expect(card).to_contain_text('鎬宇將車開回宗育家歸還')
        if name == '長樂':
            expect(card).to_contain_text('你是回程司機')
            expect(card).to_contain_text('侯～～～ 別上錯車！')
        if name in ('昱均','哲宇','德琳'):
            expect(card).to_contain_text('斗六火車站')
            expect(card).to_contain_text('於高鐵台中站下車')
        shot(filename,card)

    note = p.locator('.bike-pack-note')
    expect(note).to_contain_text('記得準備一個小背包唷！')
    shot('daypack',note)
    p.locator('#packing summary').click()
    item = p.locator('#pack-items [data-item=daypack]')
    expect(item).to_have_count(1)
    item.check()
    p.reload()
    enter_handbook(p)
    expect(item).to_be_checked()
    expect(p.locator('#gift-percent')).to_have_text('0%')
    for width in [320,375,390,430,768,1200]:
        p.set_viewport_size({'width':width,'height':780})
        p.locator('#lookup-rides').click()
        p.locator('#vehicle-loan summary').click()
        for stage in ['rides','afterLunchRides','returnRides']:
            p.locator(f'button[data-direction="{stage}"]').click()
            assert p.locator('#ride-directions button').evaluate_all('''items=>items.every(b=>
                b.scrollWidth<=b.clientWidth+1 && b.getBoundingClientRect().height>=44)'''), width
            assert p.locator('#member-panel').evaluate('el=>el.scrollWidth<=el.clientWidth+1'), width
            assert p.evaluate('document.documentElement.scrollWidth===innerWidth'), width
        for locator in [p.locator('#ride-totals'),p.locator('#member-panel'),card,note]:
            assert locator.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        assert p.evaluate('document.documentElement.scrollWidth===innerWidth')
        p.locator('#vehicle-loan summary').click()
        p.locator('#lookup-rides').click()
    assert not errors, errors
    ctx.close()
    print('Room, four roommates, name search, both transfers, handoffs, personal roles, daypack and six mobile/tablet/desktop widths OK')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine', choices=['webkit','chromium'], default='webkit')
    parser.add_argument('--executable')
    parser.add_argument('--screens', type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw,args.engine).launch(executable_path=args.executable)
        check(browser, args.url, args.screens)
        browser.close()
