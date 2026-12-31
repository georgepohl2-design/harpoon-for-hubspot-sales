// The link to Claude. Claude can't see into your Chrome, so while you're linked Harpoon keeps a copy of your board on a small
// online helper (claude-link/worker.js) for Claude to read, scrambled with a key that's made here and never stored there.
// Nothing is sent until you press Allow. All of it runs in the background worker, so there's only ever one of these at a time.
import * as store from './store.js';
import { CAP, LABEL, heat, huntersOf } from './model.js';
import { manualAccounts, newManualKey } from './manual.js';
import { closedDeals, reasonText } from './reasons.js';
import { searchCompany } from './hubspot.js';

const HELPER = 'https://harpoon-claude.georgepohl2.workers.dev'; // the same address is in manifest.json and content/claude-link.js
export const CLAUDE_ADDRESS = HELPER + '/mcp';
/** Claude's own "Add custom connector" window, with Harpoon's name and address filled in. */
export const ADD_TO_CLAUDE = `https://claude.ai/customize/connectors?${new URLSearchParams({ modal: 'add-custom-connector', connectorName: 'Harpoon', connectorUrl: CLAUDE_ADDRESS })}`;
export const isAllowPage = url => String(url || '').startsWith(HELPER + '/authorize?');

const HUB = { email: 'Email', call: 'Call', meeting: 'Meeting', form: 'Filled in a form', mailclick: 'Clicked a marketing email', mailopen: 'Opened a marketing email', ad: 'Clicked an ad', social: 'Clicked a social post', visit: 'Visited the website' };
const day = ts => ts ? new Date(ts).toISOString().slice(0, 10) : undefined;
const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));
const name = s => String(s).toLowerCase().replace(/\b(ltd|limited|inc|llc|plc|gmbh|group)\b\.?/g, '').replace(/[^\p{L}\p{N}]/gu, '') || String(s).trim().toLowerCase();

/** What Claude gets to see: picked out one thing at a time, so keys, emails, Slack and HubSpot IDs never go along. */
export async function boardForClaude() {
  const S = await store.loadSettings(), { targets = [], manual = [], cache, reasons = {}, notes = {}, claudeNotes = {} } = await store.get(['targets', 'manual', 'cache', 'reasons', 'notes', 'claudeNotes']);
  const byHand = S.source === 'manual', at = byHand ? 0 : (cache && cache.at) || 0;
  const known = Object.fromEntries(((cache && cache.accounts) || []).map(a => [a.key, a]));
  const list = byHand ? manualAccounts(manual, S) : S.token ? targets.map(t => known[t.key] || { key: t.key, name: t.name, s: 'grey' }) : [];
  const closed = closedDeals(list, reasons, notes), days = n => n == null ? undefined : day(at - n * 86400000);
  return {
    updated: at ? new Date(at).toISOString() : undefined, company: S.company || undefined, currency: S.currency, from: byHand ? 'Kept by hand' : 'HubSpot',
    hot: byHand ? undefined : `${S.hotTouches} or more touches, the last within ${S.hotDays} days`, gettingCold: byHand ? undefined : `no touch for ${S.coldDays} days or more`,
    whales: list.map((a, i) => tidy({
      rank: i + 1, name: a.name, website: a.domain, status: LABEL[a.s], heat: { hot: 'Hot', cold: 'Getting cold' }[heat(a, S)], owner: a.owner, workingOnIt: a.team && a.team.length ? huntersOf(a) : undefined,
      deal: a.deal ? tidy({ name: a.deal.name, stage: a.deal.stage, amount: a.deal.amount || undefined }) : undefined,
      won: a.s === 'won' && a.won ? tidy({ date: day(a.won.date), amount: a.won.amount }) : undefined,
      emails: a.e, calls: a.c, meetings: a.m, marketingTouches: a.mk, lastContact: days(a.last), lastMarketing: days(a.mkLast),
      closedDeals: closed.filter(d => d.a === a).slice(0, 8).map(d => tidy({ result: d.won ? 'Won' : 'Lost', name: d.name, amount: d.amount, date: day(d.date), owner: d.owner, why: reasonText(d.why), alsoSaid: d.notes.map(n => (n.by ? n.by + ': ' : '') + n.text) })),
      whyItEnded: (d => d && d.why ? reasonText(d.why) : undefined)(['won', 'lost'].includes(a.s) ? closed.find(d => d.a === a && d.won === (a.s === 'won')) : null),
      activity: (a.log || []).slice(0, 10).map(x => tidy({ date: day(x.ts), what: x.what || HUB[x.type] || x.type, who: x.who })),
      yourNote: (n => n ? tidy({ heading: n.heading, note: n.note, left: day(n.at) }) : undefined)(claudeNotes[a.key])
    }))
  };
}

// ---------- talking to the helper ----------
async function post(path, body) {
  let res, d;
  try { res = await fetch(HELPER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); d = await res.json(); }
  catch { throw Object.assign(new Error('Couldn’t reach Harpoon’s link to Claude. Check your internet connection and try again.'), { code: 'network' }); }
  if (res.status === 410) throw Object.assign(new Error('Not linked'), { code: 'gone' });
  if (!res.ok) throw Object.assign(new Error(d.error === 'full' ? 'Harpoon’s link to Claude is full right now. Please try again another day.' : d.error === 'too_big' ? 'This board is too big to share with Claude.' : 'That didn’t work. Go back to Claude and press Connect again.'), { code: d.error || 'http' });
  return d;
}
const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const print = async o => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(o))))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
const stamped = b => b.updated ? b : { ...b, updated: new Date().toISOString() }; // kept by hand: it's right as of now

/** You pressed Allow on the helper's page. Gives back Claude's address, with the one-off code on it. */
export async function allowClaude(pageUrl) {
  const S = await store.loadSettings();
  if (!S.token && S.source !== 'manual') throw new Error('Set up your own board first: open Harpoon and connect HubSpot, or go manual.');
  const q = Object.fromEntries(new URL(pageUrl).searchParams), board = await boardForClaude(), { claudeLink } = await store.get('claudeLink'), key = claudeLink ? claudeLink.key : newKey();
  const { to } = await post('/grant', { key, board: stamped(board), redirect_uri: q.redirect_uri, client_id: q.client_id, code_challenge: q.code_challenge, state: q.state });
  await store.set({ claudeLink: { ...claudeLink, key, at: Date.now(), sent: await print(board), checked: Date.now() } });
  return to;
}

let busy = null, again = false;
/** Sends the board if it changed, and picks up anything Claude has been asked to add. One at a time. */
export function syncClaude(refresh) {
  if (busy) { again = true; return busy; }
  return busy = (async () => { do { again = false; await once(refresh); } while (again); })().catch(() => { /* offline: next time */ }).finally(() => { busy = null; });
}
async function once(refresh) {
  await emptyBin();
  const { claudeLink: link } = await store.get('claudeLink'); if (!link) return;
  let done = [];
  for (let round = 0; round < 3; round++) {
    const board = await boardForClaude(), sent = await print(board);
    let r;
    try { r = await post('/sync', { key: link.key, ...(sent !== link.sent ? { board: stamped(board) } : {}), ...(done.length ? { done } : {}) }); }
    catch (e) { if (e.code === 'gone' && await stillOn(link)) await store.remove('claudeLink'); throw e; }
    if (!await stillOn(link)) return; // disconnected while this was on its way
    Object.assign(link, { sent, checked: Date.now(), used: r.used || link.used || null });
    await store.set({ claudeLink: link });
    if (!r.waiting.length) return;
    done = [];
    for (const w of r.waiting) { if (w.kind === 'add') await addWhales(w.names || [], refresh); if (w.kind === 'note') await leaveNote(w); done.push(w.n); }
  }
}
const stillOn = async link => { const { claudeLink } = await store.get('claudeLink'); return !!claudeLink && claudeLink.key === link.key; };

/** Disconnect: forget the key here, and delete the copy online. If there's no internet, the deleting is tried again until it works. */
export async function forgetClaude() {
  const { claudeLink, claudeBin = [] } = await store.get(['claudeLink', 'claudeBin']);
  if (claudeLink) await store.set({ claudeBin: [...claudeBin, claudeLink.key] });
  await store.remove(['claudeLink', 'claudeNotes']);
  await emptyBin().catch(() => {});
}
async function emptyBin() {
  const { claudeBin = [] } = await store.get('claudeBin');
  for (const key of claudeBin) await post('/forget', { key });
  if (claudeBin.length) await store.remove('claudeBin');
}

// ---------- what Claude was asked to do ----------
async function addWhales(names, refresh) {
  const S = await store.loadSettings();
  if (S.source === 'manual') {
    const { manual = [] } = await store.get('manual'), have = new Set(manual.map(r => name(r.name))), fresh = names.filter(n => !have.has(name(n)) && have.add(name(n))).slice(0, CAP - manual.length);
    if (fresh.length) await store.set({ manual: [...manual, ...fresh.map(n => ({ key: newManualKey(), name: n, s: 'red' }))], claudeDid: { at: Date.now(), added: fresh } });
    return;
  }
  if (!S.token) return;
  const found = [];
  for (const raw of names) {
    const hits = await searchCompany(S.token, raw), site = /\./.test(raw) && !/\s/.test(raw); // HubSpot down? This stops here, and it's all tried again later
    found.push(hits.length === 1 && (site || name(hits[0].name) === name(raw)) ? { key: 'hs:' + hits[0].id, id: hits[0].id, name: hits[0].name } : { key: 'u:' + raw, id: null, name: raw });
    await new Promise(r => setTimeout(r, 260)); // HubSpot allows about 4 searches a second
  }
  const { targets = [] } = await store.get('targets'), fresh = [];
  for (const t of found) if (![...targets, ...fresh].some(x => x.key === t.key || (!t.id && name(x.name) === name(t.name)))) fresh.push(t);
  fresh.splice(Math.max(0, CAP - targets.length));
  if (!fresh.length) return;
  await store.set({ targets: [...targets, ...fresh], claudeDid: { at: Date.now(), added: fresh.map(t => t.name) } });
  await refresh();
}
async function leaveNote({ whale, heading, note, sources }) {
  const { whales, keys } = await boardKeys(), i = whales.findIndex(w => name(w) === name(whale)); if (i < 0) return;
  const { claudeNotes = {} } = await store.get('claudeNotes');
  const kept = Object.fromEntries(Object.entries(claudeNotes).filter(([k]) => keys.includes(k))); // notes on whales that have left go too
  await store.set({ claudeNotes: { ...kept, [keys[i]]: { heading, note, sources: sources || [], at: Date.now() } }, claudeDid: { at: Date.now(), note: whale } });
}
async function boardKeys() {
  const S = await store.loadSettings(), { targets = [], manual = [], cache } = await store.get(['targets', 'manual', 'cache']);
  const known = Object.fromEntries(((cache && cache.accounts) || []).map(a => [a.key, a.name])), list = S.source === 'manual' ? manual : targets;
  return { whales: list.map(t => known[t.key] || t.name), keys: list.map(t => t.key) };
}
