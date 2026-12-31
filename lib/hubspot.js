// Read-only HubSpot calls. Harpoon never creates, changes or deletes anything in HubSpot.
// Auth: the one-click sign-in (hubspot-login.js), or a HubSpot service key (or an older private app access token: same format, same header), kept in chrome.storage on this computer only.
//
// Scopes the key needs (all read-only):
//   crm.objects.companies.read  - company name, website, owner, lifecycle stage, last contacted
//   crm.objects.deals.read      - deal stage, amount, close date
//   crm.objects.owners.read     - turning owner IDs into names
//   crm.objects.contacts.read   - HubSpot uses this one to unlock calls and meetings, and marketing activity (forms, email clicks, ads, website visits)
//   sales-email-read            - when emails were sent (HubSpot keeps emails behind their own permission)

import { SIGNED_IN, accessToken } from './hubspot-login.js';
import { classify, stillLost, marketingOf, teamOf, daysSince, shortName, LIFECYCLE } from './model.js';

const API = 'https://api.hubapi.com';

export class HubSpotError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function hs(token, path, { method = 'GET', body } = {}, tries = 0, stale = '') {
  let res;
  const key = token === SIGNED_IN ? await accessToken({ not: stale }) : token;
  try {
    res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new HubSpotError("Couldn't reach HubSpot. Check your internet connection and try again.", 'network');
  }
  if (res.status === 429 && tries < 4) { await sleep(1100 * (tries + 1)); return hs(token, path, { method, body }, tries + 1, stale); }
  if (res.status === 401 && token === SIGNED_IN && !stale) return hs(token, path, { method, body }, tries, key); // ran out early: renew it once
  if (res.status === 401) throw new HubSpotError(token === SIGNED_IN ? 'HubSpot has signed Harpoon out. Press Connect HubSpot in Settings.' : 'HubSpot turned down the key. Paste it again in Settings, or make a new one.', 'auth');
  if (res.status === 403) throw new HubSpotError(token === SIGNED_IN ? "HubSpot isn't letting your login see this. Your HubSpot admin can help." : 'The HubSpot key is missing a permission (scope) for this.', 'scope');
  if (!res.ok) throw new HubSpotError(`HubSpot said no (error ${res.status}). Try again in a minute.`, 'http');
  return res.status === 204 ? null : res.json();
}

const chunks = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

// a few at a time: quick, without bumping into HubSpot's speed limit
async function pool(list, fn, n = 4) {
  const q = list.slice();
  await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); }));
}

// ---------- what belongs to what ----------
// One record at a time on purpose: HubSpot doesn't let a person's own sign-in use its bulk lookups (they answer 403).

async function linkedTo(token, from, id, to) {
  const out = new Set();
  let after = '';
  for (let i = 0; i < 20; i++) {
    const r = await hs(token, `/crm/v4/objects/${from}/${id}/associations/${to}?limit=500${after ? '&after=' + encodeURIComponent(after) : ''}`);
    (r.results || []).forEach(x => out.add(String(x.toObjectId)));
    after = r.paging && r.paging.next && r.paging.next.after;
    if (!after) break;
  }
  return [...out];
}

/** { deals: { companyId: [ids] }, emails: … }. A kind this login can't see comes back as null. */
async function belongings(token, ids, kinds) {
  const map = Object.fromEntries(kinds.map(k => [k, {}])), shut = {};
  const one = async (id, k) => {
    try { map[k][id] = await linkedTo(token, 'companies', id, k); }
    catch (e) { if (e.code === 'scope') shut[k] = e; else if (!/error 404/.test(e.message)) throw e; } // 404: deleted in HubSpot
  };
  for (const k of ids.length ? kinds : []) await one(ids[0], k); // the first company, kind by kind: shows which ones we may see
  const open = kinds.filter(k => !shut[k]);
  if (open.length) await pool(ids.slice(1), async id => { // the rest: one question per company
    let all;
    try { all = (await hs(token, `/crm/v3/objects/companies/${id}?properties=name&associations=${open.join(',')}`)).associations || {}; }
    catch (e) { if (/error 404/.test(e.message)) return; if (e.code !== 'scope') throw e; }
    for (const k of open) {
      const got = all && all[k];
      if (all && !(got && got.paging && got.paging.next)) map[k][id] = [...new Set(((got && got.results) || []).map(x => String(x.id)))];
      else await one(id, k); // a long list: read all of it
    }
  });
  kinds.forEach(k => { if (shut[k]) map[k] = null; });
  return { map, shut };
}

// ---------- marketing activity ----------
// What the people at each company did lately, from the dates HubSpot keeps on their contact records.
// HubSpot keeps the latest of each kind per person, so this is "who's been active", not a full history.

const DAY = 86400000, SAME_VISIT = 30 * 60e3;
const SIGNALS = ['recent_conversion_date', 'hs_email_last_click_date', 'hs_email_last_open_date', 'hs_latest_source_timestamp', 'hs_social_last_engagement'];

async function marketing(token, ids) {
  const out = {}, since = Date.now() - 90 * DAY;
  for (const part of chunks(ids, 20)) { // HubSpot caps the length of a search
    let after;
    for (let i = 0; i < 5; i++) {
      const r = await hs(token, '/crm/v3/objects/contacts/search', { method: 'POST', body: {
        filterGroups: SIGNALS.map(s => ({ filters: [{ propertyName: 'associatedcompanyid', operator: 'IN', values: part }, { propertyName: s, operator: 'GTE', value: String(since) }] })),
        properties: ['firstname', 'lastname', 'associatedcompanyid', 'recent_conversion_event_name', 'hs_latest_source', ...SIGNALS], limit: 200, ...(after ? { after } : {}) } });
      (r.results || []).forEach(c => { const p = c.properties; if (p.associatedcompanyid) (out[String(p.associatedcompanyid)] ||= []).push(...signalsOf(p, since)); });
      after = r.paging && r.paging.next && r.paging.next.after;
      if (!after) break;
    }
  }
  return out;
}

export function signalsOf(p, since = 0) {
  const at = k => Date.parse(p[k]) || Number(p[k]) || 0, who = shortName(p.firstname, p.lastname, '') || 'Someone';
  const ad = /^PAID_(SEARCH|SOCIAL)$/.test(p.hs_latest_source || '');
  const all = [ // the most telling first
    { type: 'form', ts: at('recent_conversion_date'), what: p.recent_conversion_event_name || '' },
    { type: 'ad', ts: ad ? at('hs_latest_source_timestamp') : 0 },
    { type: 'mailclick', ts: at('hs_email_last_click_date') },
    { type: 'social', ts: at('hs_social_last_engagement') },
    { type: 'visit', ts: ad || p.hs_latest_source === 'OFFLINE' ? 0 : at('hs_latest_source_timestamp') },
    { type: 'mailopen', ts: at('hs_email_last_open_date') }
  ].filter(x => x.ts && x.ts >= since && x.ts <= Date.now() + DAY);
  const kept = [];
  all.forEach(x => { if (!kept.some(k => Math.abs(k.ts - x.ts) < SAME_VISIT)) kept.push({ ...x, who, mk: true }); }); // one sitting counts once
  return kept;
}

// ---------- connection test ----------

export async function testConnection(token) {
  const out = { ok: false, portalId: null, uiDomain: null, companies: null, checks: [] };
  const check = async (label, fn) => {
    try { await fn(); out.checks.push({ label, ok: true }); }
    catch (e) { out.checks.push({ label, ok: false, code: e.code }); if (e.code === 'auth' || e.code === 'network') throw e; }
  };
  await check('Companies', async () => {
    const r = await hs(token, '/crm/v3/objects/companies/search', { method: 'POST', body: { limit: 1, properties: ['name'] } });
    out.companies = r.total;
  });
  await check('Deals', () => hs(token, '/crm/v3/objects/deals/search', { method: 'POST', body: { limit: 1 } }));
  await check('Owners', () => hs(token, '/crm/v3/owners?limit=1'));
  await check('Calls and meetings', () => hs(token, '/crm/v3/objects/calls/search', { method: 'POST', body: { limit: 1 } }));
  await check('Emails', () => hs(token, '/crm/v3/objects/emails/search', { method: 'POST', body: { limit: 1 } }));
  try {
    const info = await hs(token, '/account-info/v3/details');
    out.portalId = info.portalId; out.uiDomain = info.uiDomain || 'app.hubspot.com';
  } catch { /* links fall back to a HubSpot search */ }
  out.ok = out.checks.every(c => c.ok);
  return out;
}

// ---------- finding companies (for adding and linking accounts) ----------

const norm = s => s.toLowerCase().replace(/\b(ltd|limited|inc|llc|plc|gmbh|group)\b\.?/g, '').replace(/[^\p{L}\p{N}]/gu, '') || s.trim().toLowerCase();
// HubSpot finds most companies' logos by itself. Only pictures HubSpot keeps are used, so no other website is told who you're after.
export function logoOf(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)hubspot-logos\.com$/.test(u.hostname) ? u.href : ''; } catch { return ''; }
}
const PROPS = ['name', 'domain', 'hubspot_owner_id'];

const sharedName = new Set(); // two people who shorten to the same name: never guess which
const ownerMail = {}; // name -> email, only to find their job title, and them in Slack. Never saved.
async function ownerNames(token) {
  const map = {};
  let after = '';
  for (let i = 0; i < 10; i++) {
    const r = await hs(token, `/crm/v3/owners?limit=500${after ? '&after=' + after : ''}`);
    (r.results || []).forEach(o => { map[o.id] = shortName(o.firstName, o.lastName, o.email); const n = map[o.id], mail = (o.email || '').toLowerCase(); if (mail) { if (ownerMail[n] && ownerMail[n] !== mail) sharedName.add(n); ownerMail[n] = mail; } });
    after = r.paging && r.paging.next && r.paging.next.after;
    if (!after) break;
  }
  return map;
}

let ownerCache = null;
/** Everyone's work email by name, to find them in Slack. Leaves out names two people share. */
export async function crewMail(token) {
  await owners(token);
  return Object.fromEntries(Object.entries(ownerMail).filter(([n]) => !sharedName.has(n)));
}
async function owners(token) {
  if (!ownerCache || ownerCache.token !== token) ownerCache = { token, map: await ownerNames(token).catch(() => ({})) };
  return ownerCache.map;
}

const toHit = (r, om) => ({ id: r.id, key: 'hs:' + r.id, name: r.properties.name || '(no name)', domain: r.properties.domain || '', owner: om[r.properties.hubspot_owner_id] || null });

/** Website first (exact), then name (ignoring capitals, punctuation, Ltd/Inc). Returns up to 5 hits. */
export async function searchCompany(token, raw) {
  const s = raw.trim();
  const om = await owners(token);
  if (/\./.test(s) && !/\s/.test(s)) {
    const d = s.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
    const r = await hs(token, '/crm/v3/objects/companies/search', { method: 'POST', body: {
      filterGroups: [{ filters: [{ propertyName: 'domain', operator: 'EQ', value: d }] }], properties: PROPS, limit: 5 } });
    return (r.results || []).map(x => toHit(x, om));
  }
  const r = await hs(token, '/crm/v3/objects/companies/search', { method: 'POST', body: { query: s, properties: PROPS, limit: 10 } });
  const all = (r.results || []).map(x => toHit(x, om));
  const n = norm(s);
  const exact = all.filter(h => norm(h.name) === n);
  if (exact.length) return exact.slice(0, 5);
  return all.slice(0, 5);
}

/** Companies ticked "Target account" in HubSpot (part of HubSpot's ABM tools). */
export async function targetAccounts(token) {
  const om = await owners(token);
  const out = [];
  let after;
  for (let i = 0; i < 2; i++) {
    const r = await hs(token, '/crm/v3/objects/companies/search', { method: 'POST', body: {
      filterGroups: [{ filters: [{ propertyName: 'hs_is_target_account', operator: 'EQ', value: 'true' }] }],
      properties: PROPS, limit: 100, ...(after ? { after } : {}) } });
    (r.results || []).forEach(x => out.push(toHit(x, om)));
    out.total = r.total; // HubSpot may have more than the 200 read here
    after = r.paging && r.paging.next && r.paging.next.after;
    if (!after) break;
  }
  return out;
}

/**
 * The touch log: the most recent few emails, calls and meetings per company, and who logged each one.
 * (HubSpot IDs grow over time, so the biggest IDs are the newest.) Returns { companyId: [{ type, ts, who }] }.
 */
async function touchLog(token, engagements, om, warnings = []) {
  const PER = 6, log = {};
  const newest = list => list.slice().sort((a, b) => (b.length - a.length) || (b > a ? 1 : b < a ? -1 : 0)).slice(0, PER);
  const types = { emails: 'email', calls: 'call', meetings: 'meeting' };
  for (const [obj, type] of Object.entries(types)) {
    const want = {}; // engagement id -> [company ids]
    Object.entries(engagements[obj] || {}).forEach(([cid, list]) => newest(list).forEach(eid => (want[eid] ||= []).push(cid)));
    for (const part of chunks(Object.keys(want), 100)) {
      try {
        const r = await hs(token, `/crm/v3/objects/${obj}/batch/read`, { method: 'POST', body: {
          inputs: part.map(id => ({ id })), properties: ['hs_timestamp', 'hubspot_owner_id'] } });
        (r.results || []).forEach(x => {
          const ts = Date.parse(x.properties.hs_timestamp) || null;
          (want[x.id] || []).forEach(cid => (log[cid] ||= []).push({ type, ts, who: om[x.properties.hubspot_owner_id] || '' }));
        });
      } catch (e) { warnings.push(`Some ${obj} could not be read: ${e.message}`); break; }
    }
  }
  return log;
}

// ---------- the quick look for deals won and lost ----------

/**
 * Deals won or lost since `since` (ms) that belong to one of the target companies. One small search when nothing's happened.
 * Returns [{ id, won, companyId, name, deal, amount, team, owner, reason, closed }]. A lost deal's id starts with L, so one that's later won still counts. team = whoever logged the touches, so the right people get the glory.
 */
export async function closedSince(token, since, companyIds, skip = []) {
  const found = [];
  let after;
  for (let i = 0; i < 10; i++) {
    const r = await hs(token, '/crm/v3/objects/deals/search', { method: 'POST', body: {
      filterGroups: [{ filters: [{ propertyName: 'hs_lastmodifieddate', operator: 'GTE', value: String(since) }] }],
      properties: ['dealname', 'amount', 'closedate', 'hs_is_closed', 'hs_is_closed_won', 'hubspot_owner_id', 'closed_won_reason', 'closed_lost_reason'], limit: 100, ...(after ? { after } : {}) } });
    (r.results || []).forEach(d => {
      d.won = d.properties.hs_is_closed_won === 'true'; d.told = (d.won ? '' : 'L') + d.id;
      if ((d.won || d.properties.hs_is_closed === 'true') && !skip.includes(d.told)) found.push(d);
    });
    after = r.paging && r.paging.next && r.paging.next.after;
    if (!after) break;
  }
  if (!found.length) return [];
  const mine = new Set(companyIds.map(String)), home = {};
  await pool(found, async d => { const c = (await linkedTo(token, 'deals', d.id, 'companies')).find(id => mine.has(id)); if (c) home[String(d.id)] = c; });
  const hits = found.filter(d => home[String(d.id)]);
  if (!hits.length) return [];
  const om = await owners(token), companies = {};
  const r = await hs(token, '/crm/v3/objects/companies/batch/read', { method: 'POST', body: {
    inputs: [...new Set(Object.values(home))].map(id => ({ id })), properties: ['name', 'hubspot_owner_id'] } });
  (r.results || []).forEach(c => { companies[c.id] = c.properties; });
  let log = {}; // never hold up a celebration: if the touches can't be read, the owner gets the credit
  try { log = await touchLog(token, (await belongings(token, [...new Set(Object.values(home))], ['emails', 'calls', 'meetings'])).map, om); } catch { /* fine */ }
  return hits.map(d => {
    const companyId = home[String(d.id)], c = companies[companyId] || {};
    return { id: d.told, won: d.won, reason: d.properties[d.won ? 'closed_won_reason' : 'closed_lost_reason'] || '', companyId, name: c.name || 'A whale', deal: d.properties.dealname || '', amount: Number(d.properties.amount) || null,
      team: teamOf(log[companyId]), owner: om[d.properties.hubspot_owner_id] || om[c.hubspot_owner_id] || null, closed: Date.parse(d.properties.closedate) || null };
  });
}

// ---------- the full refresh ----------

/**
 * targets: [{ key, id, name }] (id null = not linked yet)
 * Returns { accounts, warnings, portal }.
 */
/**
 * Job titles for the people on the board, so Harpoon can give them a rank. HubSpot doesn't share its users' titles with
 * this sign-in, but teammates are often in the CRM as contacts too: same email, with a title.
 */
async function jobTitles(token, accounts) {
  const names = [...new Set(accounts.flatMap(a => [a.owner, ...(a.team || [])]))].filter(n => n && ownerMail[n]), byMail = {}, out = {};
  for (const part of chunks(names, 50)) {
    const r = await hs(token, '/crm/v3/objects/contacts/search', { method: 'POST', body: {
      filterGroups: [{ filters: [{ propertyName: 'email', operator: 'IN', values: part.map(n => ownerMail[n]) }] }], properties: ['email', 'jobtitle'], limit: 100 } });
    (r.results || []).forEach(c => { const p = c.properties || {}; if (p.email && p.jobtitle) byMail[p.email.toLowerCase()] = p.jobtitle; });
  }
  names.forEach(n => { if (byMail[ownerMail[n]]) out[n] = byMail[ownerMail[n]]; });
  return out;
}

export async function refresh(token, targets) {
  const warnings = [];
  const linked = targets.filter(t => t.id);
  const ids = linked.map(t => String(t.id));
  const om = await owners(token);
  ownerCache = { token, map: om };

  let portal = { portalId: null, uiDomain: 'app.hubspot.com' };
  try { const info = await hs(token, '/account-info/v3/details'); portal = { portalId: info.portalId, uiDomain: info.uiDomain || 'app.hubspot.com' }; } catch { /* fine */ }

  // companies
  const companies = {};
  for (const part of chunks(ids, 100)) {
    const r = await hs(token, '/crm/v3/objects/companies/batch/read', { method: 'POST', body: {
      inputs: part.map(id => ({ id })), properties: ['name', 'domain', 'hubspot_owner_id', 'lifecyclestage', 'notes_last_contacted', 'hs_logo_url'] } });
    (r.results || []).forEach(c => { companies[c.id] = c.properties; });
  }

  // which deals / emails / calls / meetings belong to each company (each on its own, so one missing permission doesn't hide the rest)
  const { map, shut } = await belongings(token, ids, ['deals', 'emails', 'calls', 'meetings']);
  const deals = map.deals || {};
  if (shut.deals) warnings.push('Deals could not be read: ' + shut.deals.message);
  const engagements = { emails: map.emails, calls: map.calls, meetings: map.meetings };
  const hidden = Object.keys(engagements).filter(k => !engagements[k]);
  if (hidden.length) {
    const list = hidden.join(' and '), fix = [hidden.includes('emails') && 'sales-email-read', hidden.some(k => k !== 'emails') && 'crm.objects.contacts.read'].filter(Boolean).join(' and ');
    warnings.push(`Harpoon can't see ${list} yet. ${token === SIGNED_IN ? 'Your HubSpot login may not be allowed to see them: ask your HubSpot admin.' : `Add ${fix} to your HubSpot key.`}`);
  }
  let mkt = {}; // marketing activity is a bonus: the board still works without it
  if (ids.length) try { mkt = await marketing(token, ids); } catch (e) { if (e.code === 'auth' || e.code === 'network') throw e; warnings.push('Marketing activity could not be read: ' + e.message); }

  // deal details + pipeline stage names
  const allDealIds = [...new Set(Object.values(deals).flat())];
  const dealProps = {};
  for (const part of chunks(allDealIds, 100)) {
    const r = await hs(token, '/crm/v3/objects/deals/batch/read', { method: 'POST', body: {
      inputs: part.map(id => ({ id })), properties: ['dealname', 'dealstage', 'amount', 'closedate', 'pipeline', 'hs_is_closed_won', 'hs_is_closed', 'hubspot_owner_id', 'closed_won_reason', 'closed_lost_reason'] } });
    (r.results || []).forEach(d => { dealProps[d.id] = d.properties; });
  }
  const stages = {}; // stageId -> { label, order, pipeline, won, lost }
  const pipelines = {}; // pipelineId -> ordered labels (without closed-lost)
  if (allDealIds.length) {
    try {
      const r = await hs(token, '/crm/v3/pipelines/deals');
      (r.results || []).forEach(p => {
        const list = (p.stages || []).slice().sort((a, b) => a.displayOrder - b.displayOrder).map(s => {
          const closed = s.metadata && s.metadata.isClosed === 'true';
          const prob = s.metadata ? Number(s.metadata.probability) : NaN;
          const st = { id: s.id, label: s.label, order: s.displayOrder, pipeline: p.id, won: closed && prob === 1, lost: closed && prob === 0 };
          stages[s.id] = st; return st;
        });
        pipelines[p.id] = list.filter(s => !s.lost).map(s => s.label);
      });
    } catch (e) { warnings.push('Deal stage names could not be read: ' + e.message); }
  }

  const log = ids.length ? await touchLog(token, engagements, om, warnings) : {};

  const dealUrl = id => portal.portalId ? `https://${portal.uiDomain}/contacts/${portal.portalId}/record/0-3/${id}` : null;
  const companyUrl = id => portal.portalId ? `https://${portal.uiDomain}/contacts/${portal.portalId}/company/${id}` : null;

  const accounts = targets.map(t => {
    if (!t.id) {
      const a = { key: t.key, id: null, name: t.name, domain: '', unlinked: true, owner: null, life: '', e: 0, c: 0, m: 0, t: 0, last: null, deal: null, won: null, log: [] };
      return Object.assign(a, classify(a));
    }
    const id = String(t.id), p = companies[id];
    if (!p) { // deleted or merged in HubSpot
      const a = { key: t.key, id: null, name: t.name, domain: '', unlinked: true, owner: null, life: '', e: 0, c: 0, m: 0, t: 0, last: null, deal: null, won: null, log: [], missing: true };
      return Object.assign(a, classify(a));
    }
    const e = engagements.emails ? (engagements.emails[id] || []).length : null;
    const c = engagements.calls ? (engagements.calls[id] || []).length : null;
    const m = engagements.meetings ? (engagements.meetings[id] || []).length : null;
    const L = (log[id] || []).filter(x => x.ts).sort((a, b) => b.ts - a.ts);
    const M = (mkt[id] || []).sort((a, b) => b.ts - a.ts);
    const lastTs = Math.max(Date.parse(p.notes_last_contacted) || 0, L[0] ? L[0].ts : 0) || null;

    // deals: the latest closed-won deal makes it green; otherwise show the biggest open deal
    const ds = (deals[id] || []).map(did => ({ id: did, ...(dealProps[did] || {}) })).filter(d => d.dealstage);
    const wonDeals = ds.filter(d => d.hs_is_closed_won === 'true' || (stages[d.dealstage] && stages[d.dealstage].won))
      .sort((a, b) => (Date.parse(b.closedate) || 0) - (Date.parse(a.closedate) || 0));
    const open = ds.filter(d => d.hs_is_closed !== 'true' && !(stages[d.dealstage] && (stages[d.dealstage].won || stages[d.dealstage].lost)))
      .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
    let deal = null, won = null;
    if (open[0]) {
      const st = stages[open[0].dealstage];
      const list = st ? pipelines[st.pipeline] : null;
      deal = { name: open[0].dealname, amount: Number(open[0].amount) || 0, stage: st ? st.label : open[0].dealstage, stages: list || null, idx: list && st ? list.indexOf(st.label) : -1 };
    }
    if (wonDeals[0]) {
      const st = stages[wonDeals[0].dealstage];
      won = { name: wonDeals[0].dealname || '', date: Date.parse(wonDeals[0].closedate) || null, amount: Number(wonDeals[0].amount) || null, stages: st ? pipelines[st.pipeline] : null };
    } else if (p.lifecyclestage === 'customer') {
      won = { date: null, amount: null, stages: null };
    }
    // every closed deal, newest first, for the wins and losses log
    const closed = ds.filter(d => !open.includes(d)).map(d => { const w = wonDeals.includes(d); return { id: String(d.id), won: w, name: d.dealname || '', amount: Number(d.amount) || null,
      date: Date.parse(d.closedate) || null, owner: om[d.hubspot_owner_id] || null, reason: (w ? d.closed_won_reason : d.closed_lost_reason) || '', url: dealUrl(d.id) }; }).sort((x, y) => (y.date || 0) - (x.date || 0)).slice(0, 20);
    const lastLost = closed.find(d => !d.won), lost = !won && stillLost(lastLost, !!open[0], lastTs) ? lastLost : null;

    const a = {
      key: t.key, id, name: p.name || t.name, domain: p.domain || '', logo: logoOf(p.hs_logo_url), unlinked: false, url: companyUrl(id),
      owner: om[p.hubspot_owner_id] || null, team: teamOf(L),
      life: LIFECYCLE[p.lifecyclestage] || p.lifecyclestage || '',
      e, c, m, t: e == null && c == null && m == null ? null : (e || 0) + (c || 0) + (m || 0),
      last: daysSince(lastTs), deal, won, lost, closed,
      ...marketingOf(M),
      log: [...L.slice(0, 6), ...M.slice(0, 4)].sort((a, b) => b.ts - a.ts)
    };
    return Object.assign(a, classify(a));
  });

  return { accounts, warnings, portal, titles: await jobTitles(token, accounts).catch(() => ({})) };
}
