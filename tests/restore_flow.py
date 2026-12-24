"""Reload/connection checks. Only fixture bearer values and intercepted RPCs."""
import argparse
import time
from playwright.sync_api import sync_playwright, expect
from entry_flow import before_gift_reminder, enter_handbook, PIN


def check(browser, url):
    ctx = browser.new_context(is_mobile=True, has_touch=True, reduced_motion="reduce",
                              viewport={"width": 375, "height": 667}, service_workers="block")
    mode, calls, errors = ["name"], [], []
    ctx.add_init_script("""
      window.flashes=[];
      function checkFrame(){
        for(const id of ['entry','checkin','handbook']){
          if(document.getElementById(id)?.getClientRects().length && !flashes.includes(id)) flashes.push(id);
        }
        requestAnimationFrame(checkFrame);
      }
      requestAnimationFrame(checkFrame);
    """)
    def gate(route):
        h={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST"}
        if route.request.method=="OPTIONS":
            return route.fulfill(status=204,headers=h)
        op=route.request.post_data_json["op"]
        if op=="chat":
            return route.fulfill(json={"phase":"closed","now":"2026-12-24T11:00:00+08:00"},headers=h)
        calls.append(op)
        if op=="status":
            time.sleep(0.8)  # Leave the first paint visible during a slow verification.
        if mode[0]=="offline":
            return route.fulfill(status=503,headers=h)
        if mode[0]=="revoked":
            return route.fulfill(json={"error":"revoked"},headers=h)
        return route.fulfill(json={"phase": mode[0], "member":1072368,"stage":0,"host":False},headers=h)
    ctx.route("**/rest/v1/rpc/trip_gate",gate)
    def visit():
        p=ctx.new_page()
        p.on('pageerror',lambda e:errors.append(str(e)))
        before_gift_reminder(p)
        p.goto(url)
        return p
    p=visit()
    p.locator('#entry-pin').fill(PIN)
    p.locator('#check-name').wait_for()
    p.reload()
    p.locator('#check-name').wait_for()
    assert calls==['pin','status'] and 'entry' not in p.evaluate('flashes')
    mode[0]='in'
    p.locator('#check-name').fill('小嫻')
    p.locator('#check-go').click()
    enter_handbook(p)
    key='nantou.travel.v1.boarding'
    token=p.evaluate('k=>localStorage.getItem(k)',key)
    p.close()
    calls.clear()
    p=visit()
    enter_handbook(p)
    assert p.evaluate('flashes')==['handbook'] and calls==['status'], (p.evaluate('flashes'),calls)
    mode[0]='offline'
    p.reload()
    p.locator('#opening-retry').wait_for()
    assert p.evaluate('k=>localStorage.getItem(k)',key)==token
    assert not p.evaluate('flashes')
    mode[0]='in'
    p.evaluate("window.dispatchEvent(new Event('online'))")
    enter_handbook(p)
    assert p.evaluate('flashes')==['handbook']
    assert p.evaluate('k=>localStorage.getItem(k)',key)==token
    assert calls==['status']*3, calls
    p.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    p.wait_for_timeout(350)
    assert calls==['status']*4 and p.evaluate('flashes')==['handbook']
    mode[0]='revoked'
    p.reload()
    expect(p.locator('#entry-feedback')).to_contain_text('重新授權')
    assert 'handbook' not in p.evaluate('flashes')
    assert not errors, errors
    ctx.close()
    print('Reload after PIN, reopen, connection error, online, bfcache event and revoked session OK')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('--engine',default='chromium')
    parser.add_argument('--executable')
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch(executable_path=args.executable)
        check(browser,args.url)
        browser.close()
