"""Offline regression. No requests to the live room and no real device credentials."""
import argparse
import json
from datetime import datetime
from playwright.sync_api import expect, sync_playwright
from entry_flow import before_gift_reminder, unlock

def verify(browser, url):
    ctx = browser.new_context(is_mobile=True, has_touch=True, viewport={'width': 390,'height':844},
                              service_workers='block', reduced_motion='reduce')
    page = ctx.new_page()
    before_gift_reminder(page)
    errors, writes = [], []
    page.on('pageerror', lambda e: errors.append(e.message))
    closed = False
    instant = '2026-12-25T07:09:37+08:00'
    bucket = int(datetime.fromisoformat(instant).timestamp() // 600)
    def respond(route):
        if route.request.method == 'OPTIONS':
            return route.fulfill(status=204, headers={'Access-Control-Allow-Origin':'*',
                'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'})
        req = route.request.post_data_json
        op = req['op']
        d = req['data']
        assert not any(k in d for k in ('lat','lng','latitude','longitude','coords','accuracy'))
        if closed:
            response = dict(phase='closed', now='2026-12-26T23:59:00+08:00')
        else:
            response = dict(scope='trip', now=instant, closes='2026-12-26T23:59:00+08:00')
            if op != 'clock':
                response.update(phase='open', channel='offline', online=1, bucket=bucket,
                                member=d['member'], vehicle='pine', stage=0, posts=[], unread=[])
                if op == 'post':
                    writes.append(d)
                    response.update(ack=True)
        route.fulfill(json=response, headers={'Access-Control-Allow-Origin':'*'})

    page.route('https://**',lambda route:route.fulfill(json={}, headers={'Access-Control-Allow-Origin':'*'}))
    page.route('**/rest/v1/rpc/trip_chat',respond)
    page.goto(url)
    unlock(page)
    page.evaluate("""()=>{
        FleetSync.prototype.connect=function(){this.change(true)};
        window.calls=0;
        Object.defineProperty(navigator,'geolocation',{value:{
          getCurrentPosition(){window.calls++},watchPosition(){window.calls++}
        }});
        const n=memberAssignments.rides[0].passengers[0];
        localRecords.set('convoy.device',{member:fleetMemberId(n),device:'fixture',
          expires:Date.parse('2026-12-27T00:00:00+08:00')});
        choosePerson(n);
    }""")
    page.locator('#bottom-nav [href="#whispers"]').click()
    field = page.locator('#wc-input')
    expect(field).to_be_visible()
    expect(page.locator('#wc-count')).to_have_class('soon')
    expect(page.locator('#wc-sound')).to_have_attribute('aria-pressed','false')
    field.fill('拼音測試')
    field.dispatch_event('compositionstart')
    field.press('Enter')
    page.wait_for_timeout(180)
    assert not writes
    field.dispatch_event('compositionend')
    page.wait_for_timeout(150)
    field.press('Enter')
    expect(field).to_have_value('')
    assert len(writes)==1 and writes[0]['body']=='拼音測試'
    page.locator('[data-opt="stickers"]').click()
    expect(page.locator('.wc-pick')).to_have_count(16)
    assert page.locator('.wc-pick').evaluate_all("""bs=>bs.every((b,i)=>!bs[i+4]||
      b.getBoundingClientRect().bottom<=bs[i+4].getBoundingClientRect().top)""")
    page.locator('#wc-hide').click()
    page.locator('[data-opt="quick"]').click()
    expect(page.locator('#wc-options button')).to_have_count(44)
    page.locator('#wc-hide').click()
    ctx.set_offline(True)
    field.fill('上一輪的草稿')
    page.locator('#wc-send').click()
    expect(page.locator('#wc-retry')).to_be_visible()
    page.clock.fast_forward(25000)
    expect(page.locator('#wc-retry')).not_to_be_visible()
    expect(field).to_have_value('')
    assert page.evaluate('window.calls')==0
    closed = True
    ctx.set_offline(False)
    expect(page.locator('#wc-state')).to_contain_text('聖誕旅程結束啦')
    assert len(writes)==1 and not errors, errors
    ctx.close()
    print('Synthetic approved trip phone, 44 phrases, 16 stickers, IME, no GPS, cutover, reconnect and final lock OK')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('--engine',choices=['chromium','webkit'],default='chromium')
    parser.add_argument('--executable')
    args=parser.parse_args()
    with sync_playwright() as pw:
        b=getattr(pw,args.engine).launch(executable_path=args.executable)
        verify(b,args.url)
        b.close()
