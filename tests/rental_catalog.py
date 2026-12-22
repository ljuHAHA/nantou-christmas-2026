"""Check poster-order bike cards, combined filters, responsive layout and photo navigation."""
import argparse
from io import BytesIO
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from entry_flow import before_gift_reminder, unlock

# Read from the 2026-12-07 poster, in printed order from top left.
POSTER = [
    ('電輔登山自行車',350), ('電輔淑女自行車',350), ('電輔小折自行車',350),
    ('特殊款電動車 A',700), ('特殊款電動車 B',700), ('特殊款電動車 C',700),
    ('特殊款電動車 D',700), ('單人越野電動車',700), ('雙人協力電動車',700),
    ('親子雙人電動車',500), ('捷安特登山車',200), ('捷安特淑女車',200),
    ('電動單人／雙人',350), ('雙人電動協力車',700), ('20吋小童自行車',200),
    ('24吋大童自行車',200), ('捷安特牛奶車',200)
]
GROUPS = {
    '': list(range(17)), 'classic': [10,11,14,15,16], 'assist': [0,1,2],
    'electric': [3,4,5,6,7,8,9,12,13], 'family': [9,14,15],
    'special': [3,4,5,6,8,9,12,13]
}


def check(browser, url, screens):
    ctx=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,
        is_mobile=True,has_touch=True,service_workers='block',reduced_motion='reduce',ignore_https_errors=True)
    page=ctx.new_page()
    before_gift_reminder(page)
    errors=[]
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.goto(url)
    unlock(page)
    page.locator('#before-tasks a[href="#rental-guide"]').click()
    guide=page.locator('#rental-guide')
    cards=guide.locator('.bike-model')
    cat=guide.get_by_label('車款分類')
    price=guide.get_by_label('租車價格',exact=True)
    def screenshot(name, focus=None):
        if screens:
            from PIL import Image
            screens.mkdir(parents=True,exist_ok=True)
            if focus:
                focus.evaluate("e=>window.scrollBy({top:e.getBoundingClientRect().top-72,behavior:'instant'})")
            Image.open(BytesIO(page.screenshot())).convert('RGB').save(screens/(name+'.webp'),quality=91)
    expect(cards).to_have_count(17)
    expect(guide.locator('.bike-model strong')).to_have_text([n for n,p in POSTER])
    expect(guide.locator('.model-price')).to_have_text(['NT$'+str(p) for n,p in POSTER])
    for i, card in enumerate(cards.all(),1):
        image=card.locator('img')
        image.scroll_into_view_if_needed()
        image.evaluate('img=>img.decode()')
        assert image.get_attribute('src').endswith(f'/rental-20261207/{i:02}.webp')
        assert image.get_attribute('loading')=='lazy' and image.evaluate('el=>el.naturalWidth>=290')
    for width in [320,375,390,430,768,1024,1200]:
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        columns=guide.locator('.bike-model-grid').evaluate('el=>getComputedStyle(el).gridTemplateColumns.split(" ").length')
        expected_columns = 4 if width==1200 else 3 if width==1024 else 2
        assert columns==expected_columns,(width,columns)
        assert guide.locator('.bike-model').evaluate_all("""cards=>cards.every(card=>{
          const picture=card.querySelector('img').getBoundingClientRect(), name=card.querySelector('strong').getBoundingClientRect();
          return picture.bottom<=name.top+1 && card.scrollWidth<=card.clientWidth+1;
        })""")
    page.set_viewport_size({'width':390,'height':844})
    page.evaluate('document.fonts.ready')
    screenshot('catalog',guide)
    for category,indices in GROUPS.items():
        cat.select_option(category)
        for amount in ['','200','350','500','700']:
            price.select_option(amount)
            expected=[POSTER[i][0] for i in indices if not amount or POSTER[i][1]==int(amount)]
            assert guide.locator('.bike-model:visible strong').all_text_contents()==expected
            if not expected: expect(guide.get_by_role('status')).to_contain_text('沒有符合')
    cat.select_option('family')
    price.select_option('200')
    screenshot('filtered',guide.locator('.model-filters'))
    trigger=guide.locator('.bike-model:visible a').first
    trigger.tap()
    full=page.locator('#photo-full')
    full.evaluate('img=>img.decode()')
    expect(full).to_have_attribute('alt','20吋小童自行車')
    full.tap()
    expect(page.locator('#photo-zoom')).to_have_attribute('aria-pressed','true')
    page.locator('#photo-close').tap()
    expect(trigger).to_be_focused()
    expect(cat).to_have_value('family')
    poster=guide.get_by_role('link',name='查看完整租車價目表')
    poster.scroll_into_view_if_needed()
    # WebKit may scroll an occluded link into reach before dispatching a tap.
    poster.evaluate("el=>el.addEventListener('touchstart',()=>window.posterOpenY=scrollY,{once:true})")
    poster.tap()
    full.evaluate('img=>img.decode()')
    assert full.evaluate('img=>img.naturalWidth===1055 && img.naturalHeight===1490')
    assert page.locator('#guide-photo').evaluate('d=>Math.abs(d.clientHeight-innerHeight)<2 && Math.abs(d.clientWidth-innerWidth)<2')
    screenshot('poster')
    if browser.browser_type.name=='chromium':
        session=ctx.new_cdp_session(page)
        for evt,spread in [('touchStart',25),('touchMove',40),('touchMove',60),('touchMove',80),('touchEnd',0)]:
            points=[{'x':195-spread,'y':415,'id':1},{'x':195+spread,'y':415,'id':2}] if spread else []
            session.send('Input.dispatchTouchEvent',{'type':evt,'touchPoints':points})
        assert full.evaluate('img=>img.clientWidth>innerWidth*2')
        assert page.evaluate('visualViewport.scale===1')
        page.locator('#photo-zoom').tap()
    page.locator('#photo-zoom').tap()
    assert page.locator('.photo-viewport').evaluate('e=>e.scrollWidth>e.clientWidth')
    page.locator('#photo-close').tap()
    expect(poster).to_be_focused()
    assert page.evaluate('Math.abs(window.posterOpenY-scrollY)<3')
    assert page.locator('.bike-pack-note').is_visible()
    assert not errors,errors
    ctx.close()
    print('17 source-ordered cards, 30 filter combinations, 7 viewports, reader zoom, focus and return scroll OK')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--engine',choices=['webkit','chromium'],default='webkit')
    parser.add_argument('--executable')
    parser.add_argument('--screens',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch(executable_path=args.executable)
        check(browser,args.url,args.screens)
        browser.close()
