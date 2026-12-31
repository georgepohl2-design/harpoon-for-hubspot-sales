// Claude's notes on your own whales: a small "Note" button on the tile, and the note when you press it.
// Every word came from Claude, so it's always put on the page as text, never as HTML.
const LOGO = { hubspot: 'icons/logo-hubspot.png', slack: 'icons/logo-slack.png' };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const img = src => { const i = el('img'); i.src = src; i.alt = ''; return i; };
let open = '';

export function shutNote() {
  open = ''; document.querySelectorAll('.cnote').forEach(e => e.remove()); document.body.classList.remove('note-on');
  document.querySelectorAll('.cnote-b').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

/** notes: { whale key: { heading, note, sources, at } }. drop(key) takes one off. */
export function pinNotes(accounts, notes, drop) {
  document.querySelectorAll('#grid .cnote-b').forEach(e => e.remove()); if (open && !notes[open]) shutNote();
  document.querySelectorAll('#grid .tw').forEach(t => {
    const key = t.dataset.key, n = notes[key], a = accounts.find(x => x.key === key), at = t.querySelector('.stg') || t.querySelector('.name'); if (!n || !a || !at) return;
    const b = el('button', 'cnote-b'); b.type = 'button'; b.append(img('icons/em-spyglass.svg'), 'Note'); b.setAttribute('aria-label', `Claude’s note on ${a.name}`); b.setAttribute('aria-expanded', String(open === key));
    t.append(b); const w = t.getBoundingClientRect(), r = at.getBoundingClientRect();
    b.style.left = Math.min(r.right - w.left + 7, w.width - b.offsetWidth - 8) + 'px'; b.style.top = r.top - w.top + (r.height - b.offsetHeight) / 2 + 'px';
    b.onclick = e => { e.preventDefault(); e.stopPropagation(); const was = open === key; shutNote(); if (!was) show(t, b, a, n, drop); };
  });
}

function show(t, b, a, n, drop) {
  open = a.key; b.setAttribute('aria-expanded', 'true'); document.body.classList.add('note-on');
  const c = el('div', 'cnote'), by = el('div', 'by'), foot = el('div', 'foot'); c.setAttribute('role', 'note');
  by.append(img('icons/em-spyglass.svg'), `Claude’s note on ${a.name}`);
  if ((n.sources || []).length) { foot.append('From '); n.sources.forEach(s => { const x = el('span', 'src'), logo = LOGO[s.toLowerCase()]; if (logo) x.append(img(logo)); x.append(s); foot.append(x); }); }
  const off = el('button', 'linkbtn', 'Take it off'); off.type = 'button'; off.onclick = () => { shutNote(); drop(a.key); };
  foot.append(off); c.append(by, el('b', '', n.heading), el('p', '', n.note), foot); document.body.append(c);
  const r = t.getBoundingClientRect(), below = r.bottom + 8 + c.offsetHeight < innerHeight;
  c.style.left = Math.max(10, Math.min(r.left, document.documentElement.clientWidth - c.offsetWidth - 10)) + scrollX + 'px';
  c.style.top = (below ? r.bottom + 8 : Math.max(8, r.top - c.offsetHeight - 14)) + scrollY + 'px';
}
document.addEventListener('click', e => { if (open && !e.target.closest('.cnote,.cnote-b')) shutNote(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') shutNote(); });
