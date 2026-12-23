"""Offline UI regression using an intercepted RPC and synthetic GPS only."""
import argparse
from playwright.sync_api import sync_playwright, expect
from entry_flow import unlock, before_gift_reminder


def test_map(browser, url):
    context = browser.new_context(viewport={'width':390,'height':844}, has_touch=True,
                                  is_mobile=True, service_workers='block')
    page = context.new_page()
    before_gift_reminder(page)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.route('**/tile.openstreetmap.org/**', lambda r: r.fulfill(
        content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.add_init_script("""
      window.locationRequests = 0;
      Object.defineProperty(navigator,'geolocation',{value:{
        watchPosition:()=>window.locationRequests++,getCurrentPosition:()=>window.locationRequests++
      }});
    """)
    page.goto(url)
    unlock(page)
    page.evaluate('''() => {
      FleetSync.prototype.connect=()=>{};
      FleetSync.prototype.request=async(device,op,data)=>({
        level:'view', stage:data.stage, scope:'test', vehicle:'pine',
        phase:'open',now:'2026-12-25T09:01:00+08:00',closes:'2026-12-27T00:00:00+08:00',
        cars:memberAssignments.rides.map(r=>({
          id:r.vehicle, fixed_at:new Date(Date.parse('2026-12-25T09:01:00+08:00')-window.age).toISOString(),
          latitude:23.865,longitude:120.91,accuracy:12
        }))
      });
      window.age=0;
    }''')
    page.locator('.fleet-link').click()
    page.locator('#fl-name').fill('佳淯')
    page.locator('#fl-name').press('Enter')
    expect(page.locator('#fl-friends')).to_have_text('同車旅伴　若茵、小嫻')
    expect(page.locator('.fl-mark')).to_have_count(5)
    page.locator('#fl-stage').select_option('2')
    page.locator('#fl-confirm').click()
    expect(page.locator('#fl-cars .fl-carhead').nth(2)).to_contain_text('長樂車')
    for width in (320,375,390,430,768,1200):
        page.set_viewport_size({'width':width,'height':844})
        page.wait_for_timeout(320)
        page.locator('#fl-all').click()
        assert page.evaluate("""()=>{
          const dialog=document.querySelector('#fleet-dialog');
          const boxes=[...dialog.querySelectorAll('.fl-pin')].map(p=>p.getBoundingClientRect());
          return dialog.scrollWidth<=dialog.clientWidth && boxes.length===5 && boxes.every((a,i)=>
            boxes.every((b,j)=>i===j || a.top>=b.bottom || a.bottom<=b.top || a.left>=b.right || a.right<=b.left))
        }"""),width
    for age,status,count in ((65000,'定位更新暫停',5),(301000,'位置可能已過期',0)):
        page.evaluate('age=>window.age=age',age)
        page.locator('#fl-refresh').click()
        expect(page.locator('.fl-card').first).to_contain_text(status)
        expect(page.locator('.fl-mark')).to_have_count(count)
    expect(page.locator('#fl-control')).to_be_hidden()
    expect(page.locator('#fl-start')).to_be_hidden()
    assert page.evaluate('window.locationRequests') == 0
    page.locator('#fl-close').click()
    assert not errors,errors
    context.close()
    print('Synthetic five-car cold join, shared coordinates, handoff, six widths, stale and no-GPS viewer OK')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('--engine',default='chromium',choices=['chromium','webkit'])
    parser.add_argument('--executable')
    args=parser.parse_args()
    with sync_playwright() as pw:
        b=getattr(pw,args.engine).launch(executable_path=args.executable)
        test_map(b,args.url)
        b.close()
