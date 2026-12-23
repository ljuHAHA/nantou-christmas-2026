'use strict';

// Refresh the offline shell even for a returning visitor who has not entered a PIN.
const handbookRegistration = ('serviceWorker' in navigator && ['http:', 'https:'].includes(location.protocol))
  ? navigator.serviceWorker.register('./sw.js', {scope:'./', updateViaCache:'none'}).catch(() => null)
  : Promise.resolve(null);

(() => {
  const pass = { version: 2, lifetime: 7 * 24 * 60 * 60 * 1000, key: 'nantou.travel.entry' };
  const find = id => document.getElementById(id);
  const entry = find('entry'), book = find('handbook'), input = find('entry-pin');
  const feedback = find('entry-feedback'), form = find('pin-form'), reveal = find('pin-reveal');
  const submit = form.querySelector('[type="submit"]');
  const slots = Array.from(entry.querySelector('.pin-slots').children);
  let memoryPass = null;
  let persistent = true;
  let opening = false;
  let validationTimer, expiryTimer;

  function savePass(record) {
    memoryPass = record;
    if (!persistent) return;
    try {
      if (record) localStorage.setItem(pass.key, JSON.stringify(record));
      else localStorage.removeItem(pass.key);
    } catch { persistent = false; }
  }

  function currentPass() {
    let record = memoryPass;
    if (persistent) {
      try {
        const raw = localStorage.getItem(pass.key);
        if (raw === null) return null;
        try { record = JSON.parse(raw); }
        catch { savePass(null); return null; }
      } catch { persistent = false; }
    }
    const now = Date.now();
    if (record?.version === pass.version && Number.isSafeInteger(record.issuedAt) &&
        Number.isSafeInteger(record.expiresAt) && record.issuedAt <= now && now < record.expiresAt &&
        record.expiresAt - record.issuedAt === pass.lifetime) return record;
    savePass(null);
    return null;
  }

  function lockBook() {
    document.dispatchEvent(new Event('handbook-lock'));
    // Reload also disposes the map, timers and event listeners from this visit.
    book.hidden = true;
    find('opening-note').hidden = true;
    book.inert = true;
    entry.hidden = false;
    document.body.classList.add('at-entry');
    window.location.reload();
  }

  function checkVisit() {
    if (!opening) return;
    const record = currentPass();
    if (!record) { lockBook(); return; }
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(checkVisit, Math.max(1, record.expiresAt - Date.now()));
  }

  function listenForLogout() {
    const dialog = find('logout-dialog');
    const trigger = find('entry-logout');
    trigger.addEventListener('click', () => { dialog.returnValue = ''; dialog.showModal(); });
    dialog.addEventListener('close', async () => {
      if (dialog.returnValue === 'leave') {
        try { await Boarding.logout(); savePass(null); lockBook(); }
        catch { alert('無法確認登出。請連上網路再試一次。'); }
      }
      else trigger.focus();
    });
  }

  function loadScript(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = false;
      script.src = source.src;
      if (source.dataset.sprite) script.dataset.sprite = source.dataset.sprite;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  async function loadScripts() {
    // Start classic scripts in document order. Optional illustrations and forecasts
    // load after the core and never delay entry, including on a slow connection.
    const sources = find('handbook-scripts').content;
    await Promise.all(Array.from(sources.querySelectorAll('script:not([data-optional])'), loadScript));
    for (const source of sources.querySelectorAll('[data-optional]')) loadScript(source).catch(() => {});
  }

  async function openBook() {
    if (opening || !currentPass()) return;
    opening = true;
    checkVisit();
    entry.hidden = true;
    find('opening-note').hidden = false;
    book.append(find('handbook-content').content.cloneNode(true));
    try {
      await loadScripts();
    } catch {
      find('opening-note').hidden = true; entry.hidden = false;
      feedback.replaceChildren(document.createTextNode('手冊載入未完成。'));
      const retry = document.createElement('button');
      retry.type = 'button'; retry.className = 'plain-action'; retry.textContent = '重新載入手冊';
      retry.addEventListener('click', () => location.reload());
      feedback.append(retry); form.hidden = true; entry.dataset.state = 'idle';
      retry.focus(); return;
    }
    if (!currentPass()) { lockBook(); return; }
    listenForLogout();
    find('opening-note').hidden = true;
    entry.hidden = true;
    book.hidden = false;
    document.body.classList.remove('at-entry');
    const hash = location.hash.slice(1);
    const target = find(hash === 'map' ? 'itinerary' : hash) || find('trip-title');
    target.setAttribute('tabindex', '-1');
    target.focus({preventScroll:true});
    if (!hash) window.scrollTo(0, 0);
    document.dispatchEvent(new Event('handbook-open'));
  }

  function displayDigits() {
    const digits = input.value;
    for (const [i, slot] of slots.entries()) {
      slot.textContent = input.type === 'text' ? digits[i] || '' : '';
      slot.classList.toggle('filled', i < digits.length);
      slot.classList.toggle('active-slot', i === Math.min(input.selectionStart ?? digits.length, 3));
    }
    submit.disabled = digits.length !== 4;
  }

  function message(className, lines) {
    const bubble = document.createElement('p');
    bubble.className = className;
    for (const [tag, text] of lines) {
      const line = document.createElement(tag);
      line.textContent = text; bubble.append(line);
    }
    feedback.replaceChildren(bubble);
    return bubble;
  }

  let checking=true;
  async function validate() {
    if(checking)return;
    clearTimeout(validationTimer);
    if (opening || entry.dataset.state === 'success' || input.value.length !== 4) return;
    checking=input.disabled=submit.disabled=true;
    let result;
    try { result=await Boarding.enter(input.value); }
    catch { result={error:'network'}; }
    checking=input.disabled=false;
    if (result.phase==='archive')return Boarding.archiveBook();
    if (result.phase!=='name' && result.error!=='pin'){
      displayDigits();
      message('entry-bubble',[['span',result.error==='limit'?'嘗試次數已達上限，請等 10 分鐘再試。':
        result.error==='storage'?'請允許瀏覽器儲存裝置資料。':'暫時無法驗證，請確認網路後再試。']]);
      return;
    }
    if (result.error==='pin') {
      entry.dataset.state = 'error';
      const bubble = message('entry-bubble', [['span','通關密語不太對，'], ['strong','你是誰？']]);
      const last = document.createElement('span'), accent = document.createElement('b');
      accent.textContent = '侯～～～';
      last.append(accent, ' 快到群組看看線索！'); bubble.append(last);
      input.value = ''; input.setAttribute('aria-invalid', 'true');
      displayDigits(); input.focus(); keyboardLayout(); return;
    }
    entry.dataset.state = 'success';
    input.value = ''; displayDigits();
    input.disabled = reveal.disabled = true;
    input.blur();
    message('entry-success', [['strong','通關成功！'], ['span','原來是你呀！'],
      ['span','歡迎加入「' + document.title + '」！']]);
    setTimeout(Boarding.show, matchMedia('(prefers-reduced-motion: reduce)').matches ? 80 : 650);
  }

  function onInput() {
    clearTimeout(validationTimer);
    input.value = input.value.replace(/[^0-9]/g, '').slice(0,4);
    if (input.value && entry.dataset.state === 'error') {
      entry.dataset.state = 'idle'; input.removeAttribute('aria-invalid');
      feedback.replaceChildren();
    }
    displayDigits();
    if (input.value.length === 4) validationTimer = setTimeout(validate, 260);
  }

  input.addEventListener('input', onInput);
  input.addEventListener('paste', event => {
    if (!event.clipboardData) return;
    event.preventDefault();
    const digits = event.clipboardData.getData('text').replace(/[^0-9]/g, '');
    input.setRangeText(digits, input.selectionStart, input.selectionEnd, 'end');
    onInput();
  });
  input.addEventListener('select', displayDigits);
  input.addEventListener('keyup', displayDigits);
  form.addEventListener('submit', event => { event.preventDefault(); validate(); });
  reveal.addEventListener('click', () => {
    const shown = input.type === 'password';
    input.type = shown ? 'text' : 'password';
    reveal.title = shown ? '隱藏密語' : '顯示密語';
    reveal.setAttribute('aria-label', reveal.title);
    reveal.setAttribute('aria-pressed', String(shown));
    displayDigits();
  });

  function keyboardLayout() {
    const height = window.visualViewport?.height ?? innerHeight;
    const compact = !entry.hidden && document.activeElement === input && height < 520;
    entry.classList.toggle('keyboard', compact);
    if (compact) {
      entry.style.setProperty('--visual-height', height + 'px');
      const bottom = (window.visualViewport?.offsetTop || 0) + height;
      const overflow = submit.getBoundingClientRect().bottom - bottom;
      if (overflow > 0) window.scrollBy(0, Math.ceil(overflow) + 8);
    }
  }
  input.addEventListener('focus', keyboardLayout);
  input.addEventListener('blur', keyboardLayout);
  window.visualViewport?.addEventListener('resize', keyboardLayout);
  document.addEventListener('visibilitychange', () => {
    entry.classList.toggle('is-background', document.hidden);
    if (!document.hidden) checkVisit();
  });
  window.addEventListener('pageshow', checkVisit);
  window.addEventListener('storage', event => {
    if (event.key === pass.key || event.key === null) checkVisit();
  });
  // An old offline shell predates the invitation. Activate its replacement while
  // the invitation is on screen, without refreshing or interrupting PIN entry.
  handbookRegistration.then(reg => {
    if (!reg) return;
    const activateAtEntry = () => {
      if (!opening && reg.waiting) reg.waiting.postMessage('activate-update');
    };
    function watchInstall() {
      reg.installing?.addEventListener('statechange', activateAtEntry);
    }
    activateAtEntry(); watchInstall();
    reg.addEventListener('updatefound', watchInstall);
    if (!opening && reg.active && !reg.waiting && !reg.installing) reg.update().catch(() => {});
  });
  entry.classList.toggle('is-background', document.hidden);
  displayDigits();
  Boarding.init(() => {
    // Restoring a valid server session must not renew the shared timestamp
    // or invalidate another tab that is still displaying the handbook.
    if (!currentPass()) {
      const issuedAt = Date.now();
      savePass({version:pass.version, issuedAt, expiresAt:issuedAt + pass.lifetime});
    }
    openBook();
  },()=>{savePass(null);lockBook();}).finally(()=>{
    checking=false;
    if(!opening && input.value.length===4)validate();
  });
})();
