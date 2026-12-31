// A look at Harpoon linked to Claude. It only runs in the sandbox, on the made-up whales. Every word from Claude is
// written in here: nothing is sent anywhere, and no Claude account is touched. The real link comes later.
// Claude's notes on the whales: heading, words, where it came from
const N = {
  'Whale A': ['Close to the finish', 'Moved to Negotiation yesterday. Ana, their Finance Director, opened your newsletter 5 days ago. Your deals over £50k usually spend three weeks at this stage.', ['HubSpot']],
  'Whale C': ['Operations wants a demo', 'Leo, Head of Operations, asked yesterday. Jess and Sam are both in touch. Your £40k deals usually take 90 days to win. This one is on day 35.', ['HubSpot']],
  'Whale D': ['Someone’s looking around', 'Dana, their Marketing Manager, visited your website 2 days ago. They’re about the size of Whale G, a £32k win for Sam and Jess.', ['HubSpot']],
  'Whale E': ['Sam has made first contact', 'No owner in HubSpot yet, but Sam mentioned a first call in Slack on Monday. They look a lot like Whale B, a £120k win for Tom that took five months.', ['HubSpot', 'Slack']],
  'Whale H': ['Quiet, but not lost', '33 days since Jess’s last email. Companies this size usually take you six months to win. In Slack, Jess said their budget opens in January.', ['HubSpot', 'Slack']]
};
// Claude's read of the closed deals, inside the Wins and losses window
const W = {
  lost: ['Mostly money and timing', 'Whale F found something cheaper. Whale A had already spent its budget. Nobody blamed a missing feature. Whale A is talking to you again, and moved to Negotiation yesterday.', ['HubSpot', 'Slack']],
  won: ['An early meeting', 'Both wins had a meeting within two weeks of first contact. None of the lost deals did. Whale G has no reason in HubSpot, but in Slack Sam wrote: “they loved how fast we got back to them.”', ['HubSpot', 'Slack']]
};

const LOGO = { HubSpot: 'icons/logo-hubspot.png', Slack: 'icons/logo-slack.png' };
const tag = x => `<span><img src="${LOGO[x]}" alt="">${x}</span>`;
const src = (...x) => `<span class="src">${x.map(tag).join('')}</span>`;
// Things to ask in the pretend chat: button, answer. "add" is the one that fills the board.
const ASK = {
  add: ['Which companies should I add to Harpoon, and why?', `<p>I looked through your HubSpot deals and your team’s Slack chats. These 8 stand out:</p><ul>
    <li><b>Whale A</b>: £61k, your biggest open deal. It moved to Negotiation yesterday. ${src('HubSpot')}</li>
    <li><b>Whale C</b>: £40k. Their Head of Operations asked for a demo yesterday. ${src('HubSpot')}</li>
    <li><b>Whale E</b>: they look a lot like Whale B, a £120k win. Sam mentioned a first call on Monday. ${src('HubSpot', 'Slack')}</li></ul><p>Plus five more. Shall I put them on your board?</p>`],
  first: ['Which ones should I start with?', `<p>I’d start with these three:</p><ul>
    <li><b>Whale A</b>, because it’s closest to the finish. Your deals over £50k usually spend three weeks in Negotiation. ${src('HubSpot')}</li>
    <li><b>Whale C</b>, because they want a demo now. Your £40k deals usually take 90 days, and this one is on day 35. ${src('HubSpot')}</li>
    <li><b>Whale H</b>, because their budget opens in January, Jess said. It’s been 33 days since Jess’s last email. ${src('HubSpot', 'Slack')}</li></ul>`],
  lost: ['Why did we lose Whale F?', `<p>Price. They found something cheaper, and their budget was fixed. It was an £18k deal. ${src('HubSpot')}</p>`],
  won: ['What do our wins have in common?', `<p>An early meeting. Both wins had one within two weeks of first contact, and none of the lost deals did. ${src('HubSpot')}</p><p>Sam also wrote that Whale G “loved how fast we got back to them”. ${src('Slack')}</p>`]
};
const CSS = `
    .cn-b{position:absolute;z-index:4;display:inline-flex;align-items:center;gap:4px;font:600 12px Inter,sans-serif;color:#5A2BC2;background:#fff;border:1px solid #D9C9F6;border-radius:99px;padding:1px 9px 1px 5px;cursor:pointer}
    .cn-b img{width:16px;height:16px}.cn-b:hover,.cn-b[aria-expanded=true]{background:#EFE7FD}.cn-b:focus-visible{outline:2px solid #6E3BD8;outline-offset:2px}
    .cn{position:absolute;z-index:30;width:320px;box-sizing:border-box;background:#FFFDF8;border:1px solid #D9C9F6;border-radius:16px;padding:14px 17px;box-shadow:0 18px 44px -14px rgba(60,20,140,.5)}
    :is(.cn,.cn-wl) .by{display:flex;gap:7px;align-items:center;font:600 13px Inter;color:#5A2BC2}:is(.cn,.cn-wl) .by img{width:20px}
    :is(.cn,.cn-wl) b{display:block;font:600 19px/1.2 Fredoka;margin:6px 0 5px}:is(.cn,.cn-wl) p{margin:0 0 11px;font-size:14.5px;line-height:1.45}
    :is(.cn,.cn-wl) .from{display:flex;gap:6px;align-items:center;font-size:12.5px;color:#6B6478;border-top:1px solid #EBE3D3;padding-top:10px}:is(.cn,.cn-wl) .from span,#cl .src span{display:inline-flex;gap:5px;align-items:center;background:#EFE7FD;color:#5A2BC2;font-weight:600;border-radius:99px;padding:2px 9px}.from img,.src img{width:13px;height:13px;border-radius:3px}
    .pret{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pret i{font-style:normal;font-weight:600;background:#fff;border-radius:99px;padding:3px 11px}.pret i::before{content:"✓ ";color:#178A4C}
    .cn-wl{border:1px solid #D9C9F6;background:#F6F0FF;border-radius:12px;padding:12px 15px}.cn-wl b{margin:5px 0 3px}.cn-wl p{margin:0 0 9px}.cn-wl .from{border-top-color:#E2D5F8}
    body.cn-on #pop{display:none}
    #cnOb .ob-steps{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:1100px){#cnOb .ob-steps{grid-template-columns:1fr 1fr}}@media(max-width:620px){#cnOb .ob-steps{grid-template-columns:1fr}}
    body:not(.linked) .cn-b,body:not(.linked) .cn-wl{display:none}
    .linked .cn-b.new{animation:cnin .45s cubic-bezier(.2,1.5,.4,1) backwards;animation-delay:var(--d)}@keyframes cnin{from{opacity:0;transform:scale(.4)}}
    #cl{border:0;border-radius:18px;padding:0;width:min(430px,calc(100vw - 32px));color:#1f1e1b;background:#fff;box-shadow:0 30px 80px -20px rgba(20,10,40,.6)}#cl::backdrop{background:rgba(30,20,50,.55)}
    #cl .ex{background:#F3F0E8;color:#5c594f;font-size:12.5px;font-weight:600;padding:8px 22px}#cl .in{padding:20px 22px 22px;display:flex;flex-direction:column;gap:13px}
    #cl h2{font:600 21px/1.25 Inter,sans-serif}#cl p,#cl li{font-size:14.5px;line-height:1.5;color:#45433c}#cl ul{margin:0;padding-left:19px;display:grid;gap:5px}
    #cl .row{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px}#cl button{font:600 14px Inter;border-radius:9px;padding:10px 16px;border:1px solid #c9c5ba;background:#fff;cursor:pointer;color:#1f1e1b}#cl button.go{background:#1f1e1b;border-color:#1f1e1b;color:#fff}
    body.nowhales :is(.chgb,#stats,.controls,#grid,#count,.deck){display:none!important}
    #cl .fld{border:1px solid #ddd8cc;border-radius:9px;padding:8px 12px;font-size:15px}#cl .fld small{display:block;color:#6b685e;font-size:12px}
    #cl.chat{width:min(560px,calc(100vw - 32px))}#cl .log{display:flex;flex-direction:column;gap:14px}#cl .me{align-self:flex-end;background:#F0EBDF;border-radius:14px;padding:9px 14px;font-size:14.5px;max-width:85%}#cl .it{display:grid;gap:8px}
    .asks{margin:0;padding-left:18px;font-size:13.5px;display:grid;gap:3px}
    #cl.ours{width:min(480px,calc(100vw - 32px));background:var(--surface);color:var(--ink)}#cl.ours h2{font:600 24px/1.2 Fredoka,sans-serif;display:flex;align-items:center;gap:10px}#cl.ours h2 img{width:30px;height:30px}#cl.ours .in{padding-top:24px}
    #cl.ours button.go{background:var(--violet);border-color:var(--violet)}#cl.ours :is(p,li){color:var(--ink)}#cl .warn{background:#FFF6E0;border-radius:9px;padding:9px 12px;font-size:13.5px}#cl .fld{overflow-wrap:anywhere}
    #cl.chat .in{padding-bottom:18px}#cl .log{max-height:min(56vh,480px);overflow:auto;padding-right:4px}#cl .it b{font-weight:600}#cl .src{display:inline-flex;gap:5px;font-size:12px;margin-left:5px;vertical-align:1px}
    #cl .asksrow{display:flex;gap:8px;flex-wrap:wrap;border-top:1px solid #eae6db;padding-top:13px}#cl .asksrow button{border-radius:99px;padding:8px 14px;font-weight:500}`;

// fake: the standalone preview page, where HubSpot and Slack are shown as connected too
export function startClaude({ fake = false } = {}) {
  const d = document, $ = q => d.querySelector(q), KEY = 'claudePreview', all = [];
  let st = { claude: '', whales: false, closed: false }; // claude: '' not yet, 'on', 'skip'
  if (!fake) try { st = { ...st, ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }; } catch { /* start again */ }
  const save = () => { if (!fake) sessionStorage.setItem(KEY, JSON.stringify(st)); };
  const add = (el, where, html) => { el.insertAdjacentHTML(where, html); const n = where === 'afterend' ? el.nextElementSibling : el.lastElementChild; all.push(n); return n; };
  add(d.head, 'beforeend', `<style>${CSS}${fake ? '#updated{display:inline-flex!important}' : ''}</style>`);
  const panel = add($('#onboard'), 'afterend', '<section class="onboard" id="cnOb" aria-label="Getting started"></section>');
  const box = add(d.body, 'beforeend', '<dialog id="cl"></dialog>');
  const row = add($('#connSlack'), 'afterend', '<details class="conn" id="connCl"><summary><img class="cx" src="icons/logo-claude.svg" alt=""><b>Claude</b><span class="cst"></span></summary><div class="conn-in" id="clIn"></div></details>');
  const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };

  // ---------- the welcome: Claude third, target accounts last ----------
  const steps = () => {
    const { claude, whales } = st, linked = claude === 'on';
    const S4 = [['Connect your HubSpot CRM', "It's read-only: Harpoon never changes anything.", 'Done', LOGO.HubSpot], ['Set up your Slack messages', 'Your crew gets the hunt every weekday, and a celebration when a deal is won.', 'Done', LOGO.Slack],
      ['Link your Claude', 'Then ask Claude about your whales, in your own Claude chat.', linked ? 'Done' : claude === 'skip' ? 'Skipped. Add it any time in Settings.' : '', 'icons/logo-claude.svg'],
      ['Add your target accounts', linked ? 'Ask Claude which companies to go after, or add your own.' : 'Whales, we call them. 100 is the limit, but we recommend starting with 20.', whales ? 'Done' : '']];
    const n = S4.filter(x => x[2]).length, now = S4.findIndex(x => !x[2]), done = n === 4;
    const acts = ['', '', '<button class="btn small primary pulse" type="button" id="clGo">Link Claude</button>',
      linked ? '<button class="btn small primary pulse" type="button" id="clAsk">Ask Claude</button><button class="ob-skip" type="button" id="clOwn">Add my own</button>' : `<button class="btn small${claude ? ' primary pulse' : ''}" type="button" id="clOwn">Add whales</button>`];
    panel.hidden = done && st.closed;
    panel.innerHTML = `${done ? '<button class="ob-x" type="button" id="clClose">Close</button>' : ''}<div class="ob-head"><div class="ob-txt"><h2>${done ? 'All hands on deck, Captain! 🎉' : 'Welcome to Harpoon, Captain!'}</h2><p>${done ? (linked ? "Your whales are on the board. Press <b>Note</b> on a whale, or click <b>Won</b> or <b>Lost</b>, to hear from Claude." : "You're all set. Your whales are on the board.") : "Four steps and you're hunting. This is a practice run, so nothing here is real."}</p></div>
      <div class="ob-prog"><span>${n} of 4 done</span><div class="ob-bar"><i style="--p:${n * 25}%"></i></div></div></div>
      <ol class="ob-steps">${S4.map(([t, p, ok, logo], i) => `<li class="${ok ? 'done' : i === now ? 'now' : ''}"><h3><span class="ob-n">${ok ? '✓' : i + 1}</span>${t}${i === 2 && !ok ? ' <span class="ob-opt">Optional</span>' : ''}${logo ? `<img class="ob-logo" src="${logo}" alt="">` : ''}</h3><p>${p}</p>${ok ? `<span class="ok">${ok}</span>` : `<div class="ob-acts">${acts[i]}</div>`}</li>`).join('')}</ol>
      ${done ? `<div class="ob-acts" style="margin-top:12px">${linked ? '<button class="btn small primary" type="button" id="clMore">Ask Claude something</button>' : ''}<button class="ob-skip" type="button" id="clAgain">Start the practice again</button></div>` : ''}`;
    d.body.classList.toggle('linked', linked && whales); d.body.classList.toggle('nowhales', !whales);
    on('#clGo', intro); on('#clAsk', () => chat('add')); on('#clMore', () => chat()); on('#clOwn', land);
    on('#clClose', () => { st.closed = true; save(); steps(); }); on('#clAgain', () => { shut(); st = { claude: '', whales: false, closed: false }; save(); steps(); scrollTo({ top: 0 }); });
    conns();
  };
  const land = () => { st.whales = true; save(); if (box.open) box.close(); steps(); pin(true); scrollTo({ top: 0 }); };

  // ---------- linking: Harpoon's own window (the only place to skip), then the two screens in Claude ----------
  const open_ = (cls, label, html) => { box.className = cls; box.setAttribute('aria-label', label); box.innerHTML = html; if (!box.open) box.showModal(); };
  const shutBox = () => box.close();
  const intro = () => {
    open_('ours', 'Link your Claude', `<div class="in"><h2><img src="icons/logo-claude.svg" alt="">Link your Claude</h2><p>Then talk to it in your own Claude chat. Claude can:</p><ul>
      <li><b>See</b> your Harpoon board and settings</li>
      <li><b>Read</b> your deals in HubSpot and your team’s chats in Slack</li>
      <li><b>Suggest</b> companies to add, and which to start with</li>
      <li><b>Explain why</b>, and show where each reason came from</li>
      <li><b>Add</b> whales and notes to your board when you ask</li></ul>
      <div class="row"><button type="button" id="clSkip">Skip for now</button><button type="button" class="go" id="clYes">Link Claude</button></div></div>`);
    on('#clSkip', () => { st.claude = 'skip'; save(); shutBox(); steps(); }); on('#clYes', () => page(0)); $('#clYes').focus();
  };
  const PAGES = [
    ['Add custom connector', '<div class="warn">These details came from a link outside Claude. Check them before you add it.</div><div class="fld"><small>Name</small>Harpoon</div><div class="fld"><small>Address</small>Harpoon’s web address, filled in for you</div>', 'Add'],
    ['Harpoon', '<p>Added. Press Connect so Claude can:</p><ul><li>see your board and settings</li><li>add whales when you ask</li><li>leave notes on your whales</li></ul><p>Claude reads HubSpot and Slack through their own connections in Claude.</p>', 'Connect']
  ];
  const page = i => {
    const [h, b, go] = PAGES[i];
    open_('', h, `<div class="ex">Pretend: this page would be in Claude</div><div class="in"><h2>${h}</h2>${b}<div class="row"><button type="button" id="clNo">Cancel</button><button type="button" class="go" id="clYes">${go}</button></div></div>`);
    on('#clNo', shutBox); on('#clYes', () => { if (!i) return page(1); shutBox(); st.claude = 'on'; save(); steps(); conns(true); if (st.whales) pin(true); }); $('#clYes').focus();
  };

  // ---------- the pretend chat ----------
  const chat = first => {
    const log = [], left = new Set(Object.keys(ASK)); let yes = false;
    const me = t => log.push(`<div class="me">${t}</div>`), it = t => log.push(`<div class="it">${t}</div>`);
    const ask = k => { left.delete(k); me(ASK[k][0]); it(ASK[k][1]); yes = k === 'add' && !st.whales; draw(); };
    const draw = () => {
      const opts = yes ? '<button type="button" class="go" data-yes>Yes, add them</button>' : [...left].filter(k => k !== 'add' || !st.whales).map(k => `<button type="button" data-ask="${k}">${ASK[k][0]}</button>`).join('');
      open_('chat', 'Pretend Claude chat', `<div class="ex">Pretend: this chat would be in Claude</div><div class="in"><div class="log">${log.join('') || '<div class="it"><p>Ask me about your Harpoon board.</p></div>'}</div>${opts ? `<div class="asksrow">${opts}</div>` : ''}<div class="row"><button type="button" id="clNo">Back to Harpoon</button></div></div>`);
      const l = box.querySelector('.log'), last = [...l.querySelectorAll('.me')].pop(); if (last) l.scrollTop = last.offsetTop - l.offsetTop;
      on('#clNo', () => { shutBox(); if (st.whales) pin(true); });
      box.querySelectorAll('[data-ask]').forEach(b => { b.onclick = () => ask(b.dataset.ask); });
      const y = box.querySelector('[data-yes]'); if (y) y.onclick = () => { yes = false; me('Yes, add them'); it('<p>Done. All 8 are on your board, and I’ve left a note on five of them.</p>'); st.whales = true; save(); steps(); pin(); draw(); };
      const f = box.querySelector('[data-yes],[data-ask],#clNo'); if (f) f.focus({ preventScroll: true });
    };
    if (first) ask(first); else draw();
  };

  // ---------- Settings: Claude beside HubSpot and Slack. The board calls this after it has drawn the other two ----------
  const conns = place => {
    const linked = st.claude === 'on', c = row.querySelector('.cst'); c.textContent = linked ? '✓ Connected' : 'Not connected'; c.classList.toggle('on', linked);
    if (fake) {
      [['#connHs', '✓ Connected'], ['#connSlack', '✓ Connected to #whales']].forEach(([r, t]) => { const e = $(r + ' .cst'); e.textContent = t; e.classList.add('on'); });
      $('#hsNot').hidden = $('#slackOff').hidden = true; $('#hsOn').hidden = $('#slackOn').hidden = false; $('#slackWhere').textContent = 'Posting to #whales'; $('#disconnect').disabled = true;
    }
    const names = [...d.querySelectorAll('#conns .conn')].filter(e => e.querySelector('.cst.on')).map(e => e.querySelector('b').textContent), every = names.length === 3;
    $('#connSt').textContent = every ? '✓ HubSpot, Slack and Claude' : '';
    $('#clIn').innerHTML = linked ? '<span class="small">In your Claude chat, try asking:</span><ul class="asks"><li>“Which ones should I start with?”</li><li>“Add Whale J to my board.”</li><li>“Why did we lose Whale F?”</li></ul><div class="inrow"><button class="btn small" type="button" id="clOpen">Open Claude</button><button class="btn small" type="button" id="clOff">Disconnect</button></div>'
      : '<p class="small">Talk to Claude about your whales, and get its notes on your board. This is pretend, in the sandbox only.</p><div class="inrow"><button class="btn primary" type="button" id="clGo2">Link Claude</button></div>';
    on('#clGo2', intro); on('#clOpen', () => chat()); on('#clOff', () => { shut(); st.claude = ''; save(); steps(); conns(true); });
    if (!place) return;
    if (fake) $('#connHs').open = $('#connSlack').open = false;
    row.open = !linked; $('#connSec').open = !every;
    if (linked) $('#conns').append(row); else $('#conns').prepend(row);
    if (every) $('#crewSec').before($('#connSec')); else $('#manSec').before($('#connSec'));
    if (fake) d.querySelectorAll('.js-webnote').forEach(e => { e.innerHTML = ''; });
  };

  // ---------- the notes ----------
  let open = '';
  const shut = () => { open = ''; d.querySelectorAll('.cn').forEach(e => e.remove()); d.querySelectorAll('.cn-b').forEach(b => b.setAttribute('aria-expanded', 'false')); d.body.classList.remove('cn-on'); };
  const show = (n, b) => {
    shut(); open = n; b.setAttribute('aria-expanded', 'true'); d.body.classList.add('cn-on');
    const [h, p, from] = N[n], r = b.closest('.tw').getBoundingClientRect(), v = window;
    const c = d.createElement('div'); c.className = 'cn'; c.setAttribute('role', 'note');
    c.innerHTML = `<div class="by"><img src="icons/em-spyglass.svg" alt="">Claude’s note on ${n}</div><b>${h}</b><p>${p}</p><div class="from">From ${from.map(tag).join('')}</div>`;
    d.body.append(c);
    c.style.left = Math.max(10, Math.min(r.left, d.documentElement.clientWidth - 330)) + v.scrollX + 'px';
    const below = r.bottom + 8 + c.offsetHeight < v.innerHeight; c.style.top = (below ? r.bottom + 8 : Math.max(8, r.top - c.offsetHeight - 14)) + v.scrollY + 'px';
  };
  const pin = fresh => {
    d.querySelectorAll('#grid .cn-b').forEach(e => e.remove());
    d.querySelectorAll('#grid .tw').forEach(t => {
      const n = Object.keys(N).find(k => t.querySelector('.name').textContent.endsWith(k)), s = t.querySelector('.stg'); if (!n || !s) return;
      const a = t.getBoundingClientRect(), r = s.getBoundingClientRect(), b = d.createElement('button');
      b.type = 'button'; b.className = 'cn-b' + (fresh === true ? ' new' : ''); b.style.setProperty('--d', .5 + d.querySelectorAll('#grid .cn-b').length * .25 + 's'); b.dataset.n = n; b.setAttribute('aria-expanded', String(open === n)); b.setAttribute('aria-label', 'Claude’s note on ' + n); b.innerHTML = '<img src="icons/em-spyglass.svg" alt="">Note';
      b.style.left = r.right - a.left + 7 + 'px'; b.style.top = r.top - a.top + (r.height - 22) / 2 + 'px';
      b.onclick = e => { e.stopPropagation(); open === n ? shut() : show(n, b); };
      t.append(b);
    });
    const u = $('#updated'); if (fake && !u.textContent.includes('HubSpot')) u.textContent = 'Updated from HubSpot just now';
  };
  const read = () => {
    d.querySelectorAll('.cn-wl').forEach(e => e.remove());
    const on = $('#wlTabs [aria-pressed="true"]'); if (!on) return;
    const k = on.dataset.tab, [h, p, from] = W[k];
    $('#wlWhy').insertAdjacentHTML('afterend', `<section class="cn-wl" role="note"><div class="by"><img src="icons/em-spyglass.svg" alt="">Claude’s read of the deals you ${k}</div><b>${h}</b><p>${p}</p><div class="from">From ${from.map(tag).join('')}</div></section>`);
  };
  const seen = [new MutationObserver(read)]; seen[0].observe($('#wlTabs'), { childList: true });
  let q; seen.push(new MutationObserver(m => { if (m.some(x => [...x.addedNodes].some(e => e.classList && !e.classList.contains('cn-b')))) { clearTimeout(q); q = setTimeout(pin, 30); } })); seen[1].observe($('#grid'), { childList: true });
  const stop = new AbortController(), sig = { signal: stop.signal };
  addEventListener('resize', () => { shut(); setTimeout(() => { if (panel.isConnected) pin(); }, 250); }, sig);
  d.addEventListener('click', e => { if (!e.target.closest('.cn,.cn-b')) shut(); if (e.target.closest('#confirmAdd') && !st.whales) { st.whales = true; save(); steps(); } }, sig);
  d.addEventListener('keydown', e => { if (e.key === 'Escape') shut(); }, sig);
  if (fake) $('#banners').innerHTML = '<div class="banner demo">🏖️ <span><b>Sandbox</b> All pretend, with made-up whales.</span></div>';
  steps(); d.fonts.ready.then(() => { if (panel.isConnected) { pin(); d.body.dataset.claude = 'ready'; } });
  return {
    conns,
    off() { stop.abort(); seen.forEach(o => o.disconnect()); clearTimeout(q); shut(); d.querySelectorAll('.cn-b,.cn-wl').forEach(e => e.remove()); all.forEach(e => e.remove()); d.body.classList.remove('linked', 'nowhales'); delete d.body.dataset.claude; }
  };
}
