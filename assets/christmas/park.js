'use strict';

// The clock belongs to app.js. This optional scene only animates illustrations.
(() => {
  const spriteURL = document.currentScript.dataset.sprite;
  const park = document.querySelector('.christmas-park');
  const svgNS = 'http://www.w3.org/2000/svg';

  function svgNode(tag, attributes = {}) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  function part(id) {
    return svgNode('use', {href: '#park-art-' + id});
  }

  function group(attributes, ...children) {
    const node = svgNode('g', attributes);
    node.append(...children);
    return node;
  }

  function joint(name, id, mirrored = false) {
    const limb = group({class: name}, part(id));
    return mirrored ? group({transform: 'translate(120 0) scale(-1 1)'}, limb) : limb;
  }

  function figure(kind, pose) {
    const svg = svgNode('svg', {viewBox: '0 0 120 128', 'aria-hidden': 'true', focusable: 'false', class: 'park-figure pose-' + pose});
    const body = group({class: 'actor-body'});
    if (kind === 'santa') {
      const boots = [joint('foot first-foot', 'boot'), joint('foot second-foot', 'boot', true)];
      body.append(...boots, joint('arm far-arm', 'mitten'), part('santa-coat'));
      if (pose === 'sitting') body.append(...boots);
      const eyes = group({class: 'gaze'}, joint('blink', 'santa-eyes'));
      body.append(group({class: 'head'}, part('santa-head'), eyes));
      if (pose === 'shush') body.append(part('shush-hand'));
      else {
        if (pose === 'carrying') body.append(part('parcel'));
        const hand = joint('arm near-arm', 'mitten', true);
        if (pose === 'climbing') {
          hand.firstChild.append(group({transform: 'translate(-15 75) scale(.55)'}, part('star')));
        }
        body.append(group({class: 'greeting'}, hand));
      }
    } else if (kind === 'deer') {
      body.append(joint('foot first-foot', 'deer-leg'), joint('foot second-foot', 'deer-leg', true), part('deer-body'));
    } else body.append(part(kind));
    svg.append(body);
    return svg;
  }

  function prop(container, name, position) {
    const svg = svgNode('svg', {viewBox: '0 0 120 128', class: 'prop ' + position, 'aria-hidden': 'true'});
    svg.append(part(name)); container.append(svg);
  }

  function actor(container, kind, pose, label) {
    const node = document.createElement(label ? 'button' : 'div');
    node.className = 'park-actor actor-' + pose;
    if (label) {
      node.type = 'button';
      node.setAttribute('aria-label', label + '，點一下打招呼');
      // Don't animate the hit target: the jump and arm gestures belong to the artwork.
      let release;
      node.addEventListener('click', () => {
        clearTimeout(release);
        node.classList.add('greeted');
        release = setTimeout(() => node.classList.remove('greeted'), 1050);
      });
    } else node.setAttribute('aria-hidden', 'true');
    const reaction = document.createElement('span');
    reaction.className = 'park-reaction';
    reaction.append(figure(kind, pose));
    node.append(reaction); container.append(node);
  }

  function layer(parent, className) {
    const node = document.createElement('div');
    node.className = className; parent.append(node); return node;
  }

  function drawScene() {
    const stage = park.querySelector('.park-stage');
    const left = layer(stage, 'park-wing west-wing');
    prop(left, 'fir', 'tree-prop');
    prop(left, 'ladder', 'ladder-prop');
    actor(left, 'santa', 'climbing', '爬梯裝飾聖誕樹的聖誕老人');
    actor(left, 'santa', 'sitting', '坐在倒數球旁的聖誕老人');
    actor(left, 'elf', 'workshop');
    actor(left, 'snowman', 'rocking');
    const right = layer(stage, 'park-wing east-wing');
    prop(right, 'chalet', 'chalet-prop');
    actor(right, 'santa', 'waving', '揮手的聖誕老人');
    actor(right, 'santa', 'carrying', '搬禮物的聖誕老人');
    actor(right, 'cookie', 'dancing');
    prop(right, 'gifts', 'gift-prop');
    const corners = layer(stage, 'peek-window');
    actor(corners, 'santa', 'peeking', '探頭的聖誕老人');
    const lane = layer(stage, 'parade-window');
    const route = layer(lane, 'parade-route');
    const pair = layer(route, 'parade-pair');
    actor(pair, 'deer', 'galloping');
    actor(pair, 'santa', 'running', '和小麋鹿賽跑的聖誕老人');

  }

  function controlMotion() {
    const button = document.getElementById('park-motion');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const visible = new Map([park, document.querySelector('.poster'), document.querySelector('.gift-feature')].filter(Boolean).map(node => [node, true]));
    let paused = false;
    function sync() {
      document.body.classList.toggle('scenes-paused', paused || document.hidden);
      for (const [node, onScreen] of visible) node.classList.toggle('art-paused', paused || document.hidden || !onScreen);
      button.hidden = reduce.matches;
      button.setAttribute('aria-pressed', String(paused));
      button.title = paused ? '繼續角色動畫' : '暫停角色動畫';
      button.setAttribute('aria-label', button.title);
    }
    button.addEventListener('click', () => { paused = !paused; sync(); });
    document.addEventListener('visibilitychange', sync);
    if (reduce.addEventListener) reduce.addEventListener('change', sync);
    else reduce.addListener(sync);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => visible.set(entry.target, entry.isIntersecting));
        sync();
      });
      for (const node of visible.keys()) observer.observe(node);
    }
    sync();
  }

  async function prepareArt() {
    const response = await fetch(spriteURL, {credentials: 'same-origin'});
    if (!response.ok) return;
    const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    const definitions = doc.querySelector('svg > defs');
    if (!definitions || !definitions.querySelector('#park-art-shush-hand')) return;
    // Local references support joint animation in WebKit, including an installed PWA.
    const library = svgNode('svg', {class: 'symbols', width: '0', height: '0', 'aria-hidden': 'true', focusable: 'false'});
    library.append(document.importNode(definitions, true));
    document.body.prepend(library);
    drawScene();
    controlMotion();
  }
  prepareArt().catch(() => { /* The independent timer and the reminder remain available. */ });
})();
