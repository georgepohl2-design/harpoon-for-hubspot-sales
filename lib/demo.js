// Demo mode: eight made-up whales (Whale A to Whale H, matching their starting rank) and made-up people, so anyone can try Harpoon without HubSpot.
// Every name here is invented. Any likeness to a real company is a coincidence.

import { classify, marketingOf, teamOf, DEFAULT_STAGES } from './model.js';

const DAY = 86400000;

// e/c/m = emails, calls, meetings logged; last = days since the last touch
const BASE = [
  { name: 'Whale A', owner: 'Priya N.', life: 'Opportunity', e: 5, c: 1, m: 1, last: 3, deal: [61000, 'Negotiation'], past: [[400, false, 52000, 'Two-year deal', 'Timing', 'Their budget was already spent for the year.']], mk: [['mailopen', 5, 'Ana K.']] },
  { name: 'Whale B', owner: 'Tom B.', life: 'Customer', won: ['2026-02-14', 120000, 'Three-year deal', 'Relationship. Tom had known their operations lead for years.'] },
  { name: 'Whale C', owner: 'Jess R.', with: ['Sam K.'], life: 'SQL', e: 6, c: 2, m: 1, last: 8, deal: [40000, 'Demo booked'], past: [[230, false, 35000, 'Annual contract', 'Chose someone else', 'A bigger name they already used elsewhere.']], mk: [['form', 1, 'Leo P.', 'Demo request']] },  // hot
  { name: 'Whale D', owner: 'Tom B.', life: 'Lead', mk: [['visit', 2, 'Dana M.']] },                                                          // owned, never contacted
  { name: 'Whale E', owner: null, life: 'Lead' },                                                              // nobody owns it
  { name: 'Whale F', owner: 'Priya N.', life: 'SQL', e: 4, c: 1, m: 1, last: 4, lost: [2, 18000, 'Starter plan', 'Price', 'They found something cheaper and the budget was fixed.'], mk: [['form', 6, 'Sam W.', 'Report download'], ['ad', 9, 'Ida R.']] },
  { name: 'Whale G', owner: 'Sam K.', team: ['Sam K.', 'Jess R.'], life: 'Customer', won: [new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10), 32000, 'Annual contract'] },
  { name: 'Whale H', owner: 'Jess R.', life: 'Lead', e: 1, c: 0, m: 0, last: 33 }                             // getting cold
];

// Extra made-up "HubSpot" companies, so adding and linking accounts works in the demo.
const EXTRA = [
  { name: 'Whale I', owner: 'Jess R.', life: 'MQL', e: 2, c: 1, m: 0, last: 9 },
  { name: 'Whale J Ltd', owner: 'Tom B.', life: 'Lead' },
  { name: 'Whale J Inc', owner: null, life: 'Lead' },
  { name: 'Whale K', owner: null, life: 'Lead' }
];

// Made-up logos for the made-up whales: [background, drawing]. No letters, and none of them is a real company's.
const MARK = {
  // a mountain and a rising sun
  'Whale A': ['#0F766E', '<circle cx="33" cy="15" r="5" fill="#FDE68A"/><path d="M5 38 19 15l8 13 4-6 12 16z" fill="#fff"/><path d="M19 15l5.200 8.500-3.400 2.600-2.600-2.400-3.300 1.800z" fill="#99F6E4"/>'],
  // a coffee cup with steam
  'Whale B': ['#FFFFFF', '<path d="M10 21h23v9a9 9 0 0 1-9 9h-5a9 9 0 0 1-9-9z" fill="#9A3412"/><path d="M33 24h2.500a4.500 4.500 0 0 1 0 9H33" fill="none" stroke="#9A3412" stroke-width="3.500"/><path d="M17 16c-2.500-3 2.500-4.500 0-8M26 16c-2.500-3 2.500-4.500 0-8" fill="none" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>'],
  // a parcel
  'Whale C': ['#1E3A8A', '<path d="M24 7 39 15.500 24 24 9 15.500z" fill="#93C5FD"/><path d="M9 18.500 22.500 26v15L9 33.500z" fill="#fff"/><path d="M39 18.500 25.500 26v15L39 33.500z" fill="#60A5FA"/><path d="M16.500 11.200l15 8.500v6" fill="none" stroke="#1E3A8A" stroke-width="2.500"/>'],
  // a seedling
  'Whale D': ['#FFFFFF', '<path d="M24 41V22" stroke="#166534" stroke-width="4" stroke-linecap="round"/><path d="M24 27C10 27 7 18 7 11c11 0 17 5 17 16z" fill="#22C55E"/><path d="M24 23c0-9 5-14 17-15 0 9-5 15-17 15z" fill="#15803D"/>'],
  // a sailing boat
  'Whale E': ['#FFFFFF', '<path d="M22 7v23H8C14 24 19 17 22 7z" fill="#0EA5E9"/><path d="M26 12c7 4 11 10 13 18H26z" fill="#F43F5E"/><path d="M7 33h34c-2 5-6 8-11 8H18c-5 0-9-3-11-8z" fill="#0C4A6E"/>'],
  // a front door under a roof
  'Whale F': ['#1F2937', '<path d="M24 7 42 22l-3 3.500L24 13 9 25.500 6 22z" fill="#FACC15"/><path d="M12 27l12-10 12 10v13H12z" fill="#fff"/><path d="M20 40V31a4 4 0 0 1 8 0v9z" fill="#1F2937"/>'],
  // a flower
  'Whale G': ['#FFFFFF', '<g fill="#EC4899"><circle cx="24" cy="13.500" r="7"/><circle cx="34" cy="20.800" r="7"/><circle cx="30.200" cy="32.500" r="7"/><circle cx="17.800" cy="32.500" r="7"/><circle cx="14" cy="20.800" r="7"/></g><circle cx="24" cy="24" r="5.500" fill="#FBBF24"/>'],
  // a sun over the sea
  'Whale H': ['#EA580C', '<path d="M12 26a12 12 0 0 1 24 0z" fill="#FEF3C7"/><path d="M24 5v5M9.500 11.500l3.500 3.500M38.500 11.500 35 15" stroke="#FEF3C7" stroke-width="3" stroke-linecap="round"/><path d="M7 32c4-3 7-3 11 0s8 3 12 0 7-3 11 0M11 39c4-3 6-3 9 0s6 3 9 0 5-3 8 0" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round"/>']
};
const mark = n => MARK[n] ? 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="9" fill="${MARK[n][0]}"/>${MARK[n][1]}</svg>`) : '';

const slug = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

function build(r, i) {
  const a = {
    key: r.unlinked ? 'u:' + r.name : 'demo:' + slug(r.name),
    id: r.unlinked ? null : 'demo-' + slug(r.name),
    name: r.name,
    domain: r.unlinked ? '' : slug(r.name) + '.example',
    url: null,
    logo: r.unlinked ? '' : mark(r.name),
    unlinked: !!r.unlinked,
    owner: r.owner || null,
    life: r.life || '',
    e: r.e || 0, c: r.c || 0, m: r.m || 0,
    last: r.last ?? null,
    deal: null, won: null, log: []
  };
  a.t = a.e + a.c + a.m;
  if (r.deal) {
    const idx = DEFAULT_STAGES.indexOf(r.deal[1]);
    a.deal = { amount: r.deal[0], stage: r.deal[1], stages: DEFAULT_STAGES, idx };
  }
  if (r.won) a.won = { name: r.won[2], date: new Date(r.won[0]).getTime(), amount: r.won[1], stages: DEFAULT_STAGES };
  // closed deals and why, for the wins and losses log. Whale G has no reason yet, so you can try adding one.
  const past = (days, won, amount, name, group, text, date) => ({ id: `${slug(r.name)}-${days}`, won, name, amount, date: date || Date.now() - days * DAY, owner: a.owner, reason: group ? `${group}. ${text}` : '', url: null });
  if (r.lost) a.lost = past(r.lost[0], false, ...r.lost.slice(1));
  a.closed = [a.lost, a.won && { ...past('won', true, a.won.amount, a.won.name, '', '', a.won.date), reason: r.won[3] || '' }, ...(r.past || []).map(p => past(...p))].filter(Boolean);
  // a believable touch log, newest first, built from the counts
  if (a.t) {
    let e = a.e, c = a.c, m = a.m; const types = [];
    while (e + c + m > 0) { if (m) { types.push('meeting'); m--; } if (c) { types.push('call'); c--; } if (e) { types.push('email'); e--; } }
    let d = a.last;
    types.forEach((type, j) => { a.log.push({ type, who: r.with ? [a.owner, ...r.with][j % (r.with.length + 1)] : a.owner, ts: Date.now() - d * DAY }); d += 3 + (j * 5) % 7; });
  }
  a.team = r.team || teamOf(a.log);
  // marketing activity HubSpot tracks on the company's contacts: a form, an email click, an ad click, a website visit
  const M = (r.mk || []).map(([type, days, who, what]) => ({ type, who, what, mk: true, ts: Date.now() - days * DAY }));
  a.log.push(...M); Object.assign(a, marketingOf(M));
  a.log.sort((x, y) => y.ts - x.ts);
  Object.assign(a, classify(a));
  return a;
}

export const DEMO_BASE = BASE.map(build);
export const DEMO_DIRECTORY = BASE.filter(r => !r.unlinked).concat(EXTRA).map(build);

// The demo's priority order: #1 is the most important whale.
const PRIORITY = ['Whale A', 'Whale B', 'Whale C', 'Whale D', 'Whale E', 'Whale F', 'Whale G', 'Whale H'];
const DEFAULT_ORDER = PRIORITY.map(n => DEMO_BASE.find(a => a.name === n).key);

/**
 * The demo board, in priority order: the base list, minus anything thrown back,
 * plus anything added or linked. `origKey` remembers a linked account's place in the order.
 */
export function demoAccounts(state = {}) {
  const removed = new Set(state.removed || []);
  const links = state.links || {};
  const list = DEMO_BASE.filter(a => !removed.has(a.key)).map(a => {
    if (a.unlinked && links[a.key]) {
      const hit = DEMO_DIRECTORY.find(d => d.key === links[a.key]);
      if (hit) return { ...hit, origKey: a.key };
    }
    return a;
  });
  (state.added || []).forEach(k => {
    if (list.some(a => a.key === k)) return;
    const hit = DEMO_DIRECTORY.find(d => d.key === k);
    if (hit) list.push({ ...hit });
    else if (k.startsWith('u:')) list.push(build({ name: k.slice(2), unlinked: true }));
  });
  // an order saved before the demo whales were renamed won't match any of them: fall back to the default
  // (and if a demo whale has been renamed since, any saved order missing it falls back to the default too)
  const fresh = state.order && list.every(a => state.order.includes(a.origKey || a.key) || (state.added || []).includes(a.key));
  const order = fresh ? state.order : DEFAULT_ORDER.concat(state.added || []);
  const pos = a => { const i = order.indexOf(a.origKey || a.key); return i < 0 ? 1e6 + list.indexOf(a) : i; };
  return list.slice().sort((x, y) => pos(x) - pos(y));
}

const norm = s => s.toLowerCase().replace(/\b(ltd|limited|inc|llc|plc|gmbh|group)\b\.?/g, '').replace(/[^a-z0-9]/g, '');

/** Demo version of "find this company in HubSpot". */
export async function demoSearch(raw) {
  const s = raw.trim();
  let hits;
  if (/\./.test(s) && !/\s/.test(s)) {
    const d = s.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    hits = DEMO_DIRECTORY.filter(x => x.domain === d);
  } else {
    const n = norm(s);
    hits = DEMO_DIRECTORY.filter(x => norm(x.name) === n);
    if (!hits.length && n.length >= 4) hits = DEMO_DIRECTORY.filter(x => norm(x.name).startsWith(n) || n.startsWith(norm(x.name)));
  }
  return hits.map(h => ({ id: h.id, key: h.key, name: h.name, domain: h.domain, owner: h.owner }));
}

export async function demoTargetAccounts() {
  return ['Whale I', 'Whale J Ltd', 'Whale K'].map(n => DEMO_DIRECTORY.find(d => d.name === n))
    .map(h => ({ id: h.id, key: h.key, name: h.name, domain: h.domain, owner: h.owner }));
}

// A few made-up changes, so the demo shows the toolbar badge and the dots on tiles.
// Each says what the whale looked like before. Seen ones are remembered in the demo state.
const HOUR = 3600000;
const DEMO_CHANGES = [
  ['Whale G', { s: 'amber', h: '' }, 5],                        // won
  ['Whale C', { s: 'amber', h: '' }, 20],                       // heating up
  ['Whale F', { s: 'amber', h: '' }, 26],                       // got away
  ['Whale H', { s: 'amber', h: '' }, 50],                       // getting cold
  ['Whale A', { s: 'amber', h: '', d: 'Proposal' }, 30]       // deal moved to Negotiation
];
export function demoWatch(accounts, state = {}, stateOf) {
  const seenKeys = new Set(state.seenChanges || []);
  const changes = {};
  DEMO_CHANGES.forEach(([name, from, hoursAgo]) => {
    const a = accounts.find(x => x.name === name);
    if (!a || seenKeys.has(a.key)) return;
    changes[a.key] = { from, to: stateOf(a), at: Date.now() - hoursAgo * HOUR };
  });
  return { seen: {}, changes };
}
