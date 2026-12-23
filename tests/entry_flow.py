"""Exercise the public invitation and its normal browser entry points with Playwright."""
import argparse
import json
from datetime import datetime
from pathlib import Path
from playwright.sync_api import sync_playwright

PIN = '1234'  # Fixture only. Do not use live credentials in tests.
KEY = 'nantou.travel.entry'
WEEK = 7 * 24 * 60 * 60 * 1000
SIZES = [(320, 568), (375, 667), (390, 844), (430, 932), (768, 1024), (1200, 900)]


def before_gift_reminder(page):
    # Keep layout and roster checks independent of the daily gift prompt.
    page.clock.install(time=datetime.fromisoformat('2026-12-18T12:00:00+08:00'))


def enter_handbook(page):
    page.locator('#handbook').wait_for()
    reminder = page.locator('#gathering-dialog')
    if reminder.is_visible():
        reminder.locator('#gather-close').click()
        reminder.wait_for(state='hidden')


def mock_gate(page, name='小嫻', chat=None):
    """Keep browser regression fixtures completely separate from live sessions."""
    context=page.context
    if getattr(context, '_boarding_fixture', None):
        return context._boarding_fixture
    state={'member':sum(ord(c)*(31**i) for i,c in enumerate(reversed(name))), 'active':False}
    context._boarding_fixture=state
    def respond(route):
        headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}
        if route.request.method=='OPTIONS':
            return route.fulfill(status=204,headers=headers)
        req=route.request.post_data_json
        op=req['op']
        if op=='chat' and chat:
            return chat(route)
        reply=dict(error='revoked')
        if op=='pin':
            reply=dict(phase='name') if req['data']['pin']==PIN else dict(error='pin')
        elif op in ('login','status'):
            if op=='login':
                if not state.get('bound') and not req['data'].get('confirm'):
                    return route.fulfill(json=dict(phase='confirm',member=state['member']),headers=headers)
                state['bound']=state['active']=req['data']['member']==state['member']
            if state['active']:
                reply=dict(phase='in',member=state['member'],stage=0,host=False)
        elif op=='logout':
            state['active']=False
            reply=dict(phase='out')
        elif op=='chat':
            reply=dict(phase='closed',now='2026-12-24T23:30:00+08:00')
        route.fulfill(json=reply,headers=headers)
    context.route('**/rest/v1/rpc/trip_gate',respond)
    return state


def unlock(page, mode='auto', dismiss=True, name='小嫻', chat=None):
    fixture=mock_gate(page,name,chat)
    first=not fixture.get('bound')
    field = page.locator('#entry-pin')
    field.fill(PIN)
    if mode == 'keyboard':
        field.press('Enter')
    elif mode == 'button':
        page.locator('#pin-form .entry-submit').click()
    page.locator('#check-name').fill(name)
    page.locator('#check-go').click()
    if first:
        page.get_by_role('button',name='沒錯，就是我！').click()
    if dismiss:
        enter_handbook(page)
    else:
        page.locator('#handbook').wait_for()


def fixture_member(page, name, dismiss=True):
    """Load another authenticated test session. Search alone cannot change identity."""
    state=page.context._boarding_fixture
    state['member']=sum(ord(c)*(31**i) for i,c in enumerate(reversed(name)))
    page.reload(wait_until='domcontentloaded')
    if dismiss:
        enter_handbook(page)
    else:
        page.locator('#handbook').wait_for()
    assert page.evaluate('Boarding.name')==name


def dimensions(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    for selector in ['#entry-title', '#entry-feedback', '.pin-grid', '#pin-form .entry-submit']:
        box = page.locator(selector).bounding_box()
        assert box and box['x'] >= 0 and box['x'] + box['width'] <= page.viewport_size['width'] + 1, selector
    assert page.locator('#entry-pin').evaluate("e=>parseFloat(getComputedStyle(e).fontSize)>=16")
    assert page.locator('.pin-grid').bounding_box()['y'] >= page.locator('#entry-feedback').evaluate('e=>e.getBoundingClientRect().bottom')


def panel(page, name):
    page.locator('#entry-logout').click()
    assert page.locator('#logout-dialog').is_visible()
    page.get_by_role('button', name=name).click()


def visual_flow(browser, args, size):
    w, h = size
    ctx = browser.new_context(viewport={'width':w,'height':h}, device_scale_factor=2 if args.screenshots else 1,
                              has_touch=w<800, is_mobile=w<800, service_workers='block', ignore_https_errors=True)
    page = ctx.new_page()
    before_gift_reminder(page)
    page_errors, network, console_errors = [], [], []
    page.on('pageerror', lambda exc: page_errors.append(str(exc)))
    page.on('console', lambda msg: console_errors.append(msg.text) if msg.type=='error' else None)
    page.on('request', lambda req: network.append(req.url))
    mock_gate(page)
    page.goto(args.url+'#members')
    page.locator('#pin-form').wait_for()
    assert page.locator('#members,#bottom-nav,#meet-time').count()==0
    assert not any(x in url for url in network for x in ['app.js','park.js','leaflet','open-meteo','openstreetmap','project-osrm'])
    assert PIN not in page.locator('body').inner_text() and '耶穌愛我' not in page.locator('body').inner_text()
    field = page.locator('#entry-pin')
    assert field.get_attribute('inputmode')=='numeric'
    dimensions(page)
    def photo(state):
        if args.screenshots and w==390:
            args.screenshots.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=str(args.screenshots/f'gate-{state}.png'))
    photo('invitation')
    field.fill('a!'); assert field.input_value()==''
    field.fill('123'); field.press('Backspace')
    assert field.input_value()=='12' and page.locator('#pin-form .entry-submit').is_disabled()
    field.press('Enter'); assert page.locator('#entry').get_attribute('data-state')=='idle'
    page.locator('#pin-reveal').click()
    assert field.get_attribute('type')=='text' and page.locator('.pin-slots').inner_text().replace('\n','')=='12'
    page.locator('#pin-reveal').click(); assert field.get_attribute('type')=='password'
    field.fill('98765')
    assert field.input_value()=='9876'
    page.locator('.entry-bubble').wait_for()
    assert field.input_value()=='' and field.get_attribute('aria-invalid')=='true'
    assert page.locator('.entry-bubble').text_content()=='通關密語不太對，你是誰？侯～～～ 快到群組看看線索！'
    assert page.locator('.entry-question').evaluate("e=>getComputedStyle(e).opacity")=='1'
    dimensions(page); page.wait_for_timeout(350); photo('try-again')
    field.fill('1'); assert page.locator('.entry-bubble').count()==0
    field.fill('')
    # Keep the 260 ms auto-submit from racing a manual click on slow WebKit.
    if w in (320,375):
        page.clock.pause_at(datetime.fromisoformat('2026-12-18T12:05:00+08:00'))
    field.evaluate("""(e, pin) => { const event=new Event('paste',{bubbles:true,cancelable:true});
      Object.defineProperty(event,'clipboardData',{value:{getData:()=>pin}}); e.dispatchEvent(event); }""", PIN)
    if w==375: field.press('Enter')
    elif w==320: page.locator('#pin-form .entry-submit').click()
    if w in (320,375): page.clock.resume()
    page.locator('.entry-success').wait_for()
    assert page.locator('.entry-success').inner_text().splitlines()==['通關成功！','原來是你呀！','歡迎加入「湘涵小組・聖誕去旅行」！']
    page.wait_for_timeout(180); photo('welcome')
    page.locator('#check-name').fill('無此姓名')
    page.locator('#check-go').click()
    assert '找不到你耶' in page.locator('#check-status').inner_text()
    page.locator('#check-name').fill('  宜嫻  ')
    page.locator('#check-go').click()
    page.get_by_text('確定你是小嫻嗎？').wait_for()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    photo('confirm')
    page.get_by_role('button',name='重新輸入',exact=True).click()
    page.locator('#check-name').fill('小嫻')
    page.locator('#check-go').click()
    page.get_by_role('button',name='沒錯，就是我！').click()
    enter_handbook(page)
    assert '小嫻的旅行卡' in page.locator('#personal-card').inner_text()
    assert page.url.endswith('#members')
    page.wait_for_function("Math.abs(document.getElementById('members').getBoundingClientRect().top)<innerHeight")
    assert page.locator('#handbook .masthead').count()==1
    record = json.loads(page.evaluate('(key)=>localStorage.getItem(key)', KEY))
    assert set(record)=={'version','issuedAt','expiresAt'} and record['expiresAt']-record['issuedAt']==WEEK
    assert not page_errors and not console_errors,(page_errors,console_errors)
    ctx.close()
    print(args.engine,w,'input, feedback, route and layout OK',flush=True)


def sessions(browser,args):
    ctx=browser.new_context(reduced_motion='reduce',service_workers='block',ignore_https_errors=True)
    p=ctx.new_page()
    p.clock.install(time=datetime.fromisoformat('2026-12-03T14:00:00+08:00'))
    for path in ['', 'index.html#itinerary','#map','#lookup-rides','#lookup-rooms','#packing']:
        p.goto(args.url+path); assert p.locator('#entry').is_visible() and p.locator('#handbook').is_hidden()
    assert p.locator('.entry-santa').evaluate("e=>getComputedStyle(e).animationName")=='none'
    fixture=mock_gate(p)
    unlock(p)
    p.locator('#packing[open]').wait_for()
    p.locator('#member-search').fill('長樂');p.locator('#member-search').press('Enter')
    p.locator('[data-item=gift]').check()
    p.reload();enter_handbook(p)
    assert p.locator('#gift-ready').is_checked() and '小嫻' in p.locator('#personal-card').inner_text()
    other=ctx.new_page();other.clock.install(time=datetime.fromisoformat('2026-12-03T14:01:00+08:00'))
    other.goto(args.url+'#lookup-rooms');enter_handbook(other)
    assert other.locator('#lookup-rooms').get_attribute('aria-expanded')=='true'
    panel(p,'繼續留在這裡');assert p.locator('#handbook').is_visible()
    panel(p,'確認登出');p.locator('#entry-pin').wait_for();other.locator('#entry-pin').wait_for()
    assert p.evaluate('(key)=>localStorage.getItem(key)', KEY) is None
    unlock(p,'keyboard');assert p.locator('#gift-ready').is_checked() and '小嫻' in p.locator('#personal-card').inner_text()
    rec=p.evaluate('(key)=>JSON.parse(localStorage.getItem(key))',KEY)
    fixture['active']=False
    p.clock.fast_forward(25000)
    p.locator('#entry-pin').wait_for()
    assert not p.locator('#handbook').is_visible()
    for bad in ['oops','null',json.dumps({'version':99,'issuedAt':rec['issuedAt'],'expiresAt':rec['expiresAt']}),
                json.dumps({'version':1,'issuedAt':'x','expiresAt':rec['expiresAt']}),
                json.dumps({'version':1,'issuedAt':1,'expiresAt':9999999999999})]:
        p.evaluate('([k,v])=>localStorage.setItem(k,v)',[KEY,bad]);p.reload()
        p.wait_for_timeout(200)
        assert p.locator('#entry-pin').is_visible() and not p.locator('#handbook').is_visible()
    ctx.close()
    ctx=browser.new_context(service_workers='block',ignore_https_errors=True)
    ctx.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('storage unavailable')}})")
    p=ctx.new_page();before_gift_reminder(p);p.route('**/assets/christmas/**',lambda r:r.abort())
    mock_gate(p)
    p.goto(args.url+'index.html#lookup-rides')
    p.locator('#entry-pin').fill(PIN)
    p.locator('#entry-feedback').get_by_text('請允許瀏覽器儲存裝置資料。').wait_for()
    assert not p.locator('#handbook').is_visible()
    ctx.close()
    print(args.engine,'logout, second tab, expiry, invalid records, blocked storage and art, saved checklist OK',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://localhost:3000/')
    parser.add_argument('--engine',choices=['webkit','chromium'],default='chromium')
    parser.add_argument('--executable')
    parser.add_argument('--screenshots',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch(executable_path=args.executable)
        for size in SIZES: visual_flow(browser,args,size)
        sessions(browser,args);browser.close()
