"""Keyboard geometry simulation only. No real phone, GPS, accounts or messages."""
import argparse
from datetime import datetime
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from entry_flow import before_gift_reminder, unlock

def check(browser, url, screens):
    ctx=browser.new_context(is_mobile=True, has_touch=True, reduced_motion='reduce',
                            viewport={'width':390,'height':844}, service_workers='block')
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    before_gift_reminder(p)
    p.goto(url)
    instant='2026-12-25T10:02:00+08:00'
    bucket=int(datetime.fromisoformat(instant).timestamp()//600)
    rows,actions=[],[]
    def append(i):
        rows.append([str(i),753868,0,'pine',instant,'say','第 '+str(i)+' 則悄悄話',[]])
    for i in range(35):
        append(i)
    def respond(route):
        d=route.request.post_data_json['data']
        reply=dict(now=instant,scope='trip',closes='2026-12-26T23:59:00+08:00')
        if d['what']!='clock':
            reply.update(phase='open',channel='local',member=d['member'],stage=0,vehicle='pine',
                         online=2,onlineIds=[753868,d['member']],bucket=bucket,posts=rows)
            if d['what']=='read' and 'through' in d:
                reply.update(posts=[[r[0],r[7]] if int(r[0])<=int(d['through']) else r for r in rows])
            if d['what'] in ('post','react','vote'):
                actions.append(d)
                reply.update(ack=True)
        route.fulfill(json=reply,headers={'Access-Control-Allow-Origin':'*'})
    p.route_web_socket('**/realtime/v1/websocket*',lambda ws:None)
    unlock(p,chat=respond)
    p.evaluate("""()=>{
      FleetSync.prototype.connect=function(){window.tick=this.refresh;this.change(true)};
      window.scrollTo({top:620,behavior:'instant'});
      window.savedY=scrollY;
      window.mockViewport=(h,y)=>{
        Object.defineProperties(visualViewport,{height:{value:h,configurable:true},offsetTop:{value:y,configurable:true}});
        visualViewport.dispatchEvent(new Event('resize'));
        visualViewport.dispatchEvent(new Event('scroll'));
      };
    }""")
    p.locator('#bottom-nav a[href="#whispers"]').click()
    feed,field=p.locator('#wc-feed'),p.locator('#wc-input')
    expect(p.locator('.wc-row')).to_have_count(35)
    expect(p.locator('.continuation')).to_have_count(34)
    assert field.evaluate('t=>parseFloat(getComputedStyle(t).fontSize)>=16')
    p.locator('#wc-online').click()
    expect(p.locator('.wc-me .wc-vehicle')).to_have_count(2)
    assert p.locator('.wc-me .wc-vehicle').evaluate_all("a=>a.every(x=>getComputedStyle(x).color==='rgb(166, 76, 112)')")
    p.locator('#wc-hide').click()
    field.fill('耶誕\n我來了')
    for width,height,offset in [(320,287,53),(375,348,0),(430,468,33),(390,372,41)]:
        p.set_viewport_size({'width':width,'height':844})
        p.evaluate('([h,y])=>mockViewport(h,y)',[height,offset])
        expect(p.locator('#wc-tools')).to_be_hidden()
        p.wait_for_timeout(180)
        bounds=p.evaluate("""()=>{
          const box=s=>document.querySelector(s).getBoundingClientRect();
          const dialog=document.querySelector('#whispers');
          return [box('#whispers').top,box('#whispers').bottom,box('#wc-input').bottom,
                  box('#wc-count').bottom,box('#wc-feed').top,box('#wc-feed').height,
                  dialog.scrollWidth-dialog.clientWidth,getComputedStyle(document.body).position];
        }""")
        y,bottom,editor,timer,top,area,overflow,locked=bounds
        assert abs(y-offset)<2 and abs(bottom-height-offset)<2 and 0<=bottom-editor<20,bounds
        assert area>45 and timer<=top and overflow<=1 and locked=='fixed',bounds
    if screens:
        screens.mkdir(parents=True,exist_ok=True)
        p.screenshot(path=screens/'chat-resized.png')
    p.evaluate("""()=>{
      const field=document.getElementById('wc-input');
      field.setSelectionRange(2,2);window.savedInput=field;
      window.savedRow=document.getElementById('wc-10');
      document.getElementById('wc-feed').scrollTop=142;
    }""")
    p.wait_for_timeout(120)
    field.dispatch_event('compositionstart')
    # A physical Enter on a synthetic IME would insert a native newline.
    field.dispatch_event('keydown',dict(key='Enter',isComposing=True))
    rows[-1][7]=[[1,1,1,False]]
    append(35)
    p.evaluate('tick()')
    expect(p.locator('#wc-35')).to_be_attached()
    expect(p.locator('#wc-bottom')).to_contain_text('有新訊息')
    expect(p.locator('#wc-34 .wc-replies button')).to_have_count(1)
    assert not actions
    assert field.evaluate("t=>t===savedInput")
    expect(field).to_be_focused()
    assert field.evaluate("t=>t.selectionStart") == 2
    assert p.evaluate("savedRow===document.getElementById('wc-10')")
    expect(field).to_have_value('耶誕\n我來了')
    assert abs(feed.evaluate('e=>e.scrollTop')-142)<2
    field.dispatch_event('compositionend')
    field.fill('耶誕\n我來了')
    p.locator('#wc-send').click()
    expect(field).to_have_value('')
    expect(field).to_be_focused()
    assert len(actions)==1 and actions[0]['body']=='耶誕\n我來了'
    p.evaluate('mockViewport(844,0)')
    expect(p.locator('#wc-tools')).to_be_visible()
    p.locator('#wc-bottom').click()
    expect(p.locator('#wc-bottom')).to_be_hidden()
    p.locator('#wc-35 .wc-line button').click()
    expect(p.locator('#wc-options button')).to_have_count(6)
    p.locator('#wc-hide').click()
    p.locator('[data-opt=poll]').click()
    expect(p.locator('#wc-options button')).to_have_count(5)
    p.locator('#wc-hide').click()
    p.locator('[data-opt=topic]').click()
    expect(p.locator('#wc-options h3')).to_be_visible()
    p.locator('#wc-close').click()
    p.wait_for_function('Math.abs(scrollY-savedY)<3')
    assert not errors,errors
    ctx.close()
    print('Visual viewport simulation, scroll lock, grouping, IME, focus, deltas, panels and restoration OK')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('--engine',default='chromium')
    parser.add_argument('--executable')
    parser.add_argument('--screens',type=Path)
    a=parser.parse_args()
    with sync_playwright() as pw:
        b=getattr(pw,a.engine).launch(executable_path=a.executable)
        check(b,a.url,a.screens)
        b.close()
