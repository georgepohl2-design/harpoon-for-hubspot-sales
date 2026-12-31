// Harpoon's rules, in one place: tile colours, hot/cold, money, the Slack notification, the schedule.
// Used by the board page and by the background scheduler.

export const CAP = 100;
export const HARPOON_LINK = 'https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/open/';
export const DEFAULT_STAGES = ['Discovery', 'Demo booked', 'Proposal', 'Negotiation', 'Closed won'];

export const LABEL = { won: 'Won', amber: 'Being contacted', red: 'Not contacted', lost: 'Lost', grey: 'Not linked' };

export const LIFECYCLE = {
  subscriber: 'Subscriber', lead: 'Lead', marketingqualifiedlead: 'MQL', salesqualifiedlead: 'SQL',
  opportunity: 'Opportunity', customer: 'Customer', evangelist: 'Evangelist', other: 'Other'
};

/**
 * The colour rules (George's red/amber/green):
 *   grey  = not matched to a HubSpot company yet
 *   green = a customer, or has a closed-won deal
 *   slate = its last deal was lost, and nobody's gone back to it yet (see stillLost)
 *   red   = nobody owns it, or it has an owner but nothing is logged
 *   amber = has an owner and at least one logged email, call or meeting
 */
export function classify(a) {
  if (a.unlinked) return { s: 'grey', why: null };
  if (a.won) return { s: 'won', why: null };
  if (a.lost) return { s: 'lost', why: null };
  if (!a.owner) return { s: 'red', why: 'noowner' };
  if ((a.t || 0) > 0 || a.last != null) return { s: 'amber', why: null };
  return { s: 'red', why: 'nocontact' };
}

// A whale stays lost until a new deal opens, or someone's back in touch (more than two weeks later, so the goodbye emails don't count).
export const stillLost = (lost, hasOpenDeal, lastTouch) => !!lost && !hasOpenDeal && !(lastTouch && lost.date && lastTouch - lost.date > 14 * 86400000);

// Marketing activity: things their people did (forms, email clicks, ads, website visits). It never means "contacted",
// but it does count towards hot, and keeps a whale from going cold.
// Newsletter opens are shown but not counted: some email apps "open" everything by themselves.
export function marketingOf(list) {
  const real = list.filter(x => x.type !== 'mailopen');
  return { mk: real.length, mkLast: real.length ? daysSince(Math.max(...real.map(x => x.ts))) : null };
}
export const lastSign = a => a.mkLast == null ? a.last : a.last == null ? a.mkLast : Math.min(a.last, a.mkLast);

/** 'hot' | 'cold' | '' for amber accounts. */
export function heat(a, S) {
  if (a.s !== 'amber') return '';
  if (a.manual) return a.heat || ''; // manual mode: you say if it's hot or getting cold
  const last = lastSign(a), n = (a.t || 0) + (a.mk || 0);
  if (last != null && last >= S.coldDays) return 'cold';
  if (n >= S.hotTouches && last != null && last <= S.hotDays) return 'hot';
  return '';
}

export function money(n, cur = '£') {
  if (n == null || isNaN(n)) return '';
  if (n >= 1000) return cur + (n / 1000).toLocaleString('en-GB', { maximumFractionDigits: 1 }) + 'k';
  return cur + Math.round(n).toLocaleString('en-GB');
}

export function moneyFull(n, cur = '£') {
  if (n == null || isNaN(n)) return '';
  return cur + Math.round(n).toLocaleString('en-GB');
}

export const ago = d => d == null ? 'never' : d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;

export const daysSince = ts => ts ? Math.max(0, Math.floor((Date.now() - ts) / 86400000)) : null;

export function shortName(first, last, email) {
  const f = (first || '').trim(), l = (last || '').trim();
  if (f && l) return `${f} ${l[0]}.`;
  if (f || l) return f || l;
  return email ? email.split('@')[0] : 'Someone';
}

// ---------- the Slack notification ----------

/**
 * The board as data for the Slack messages, so the preview and Slack always match.
 * accounts arrive in priority order: #1 is the most important whale.
 * S.hunting = 'solo' is the personal version, for one SDR, BDR or AE: no owner names, no @-mentions,
 * and a pipeline / won line to bring to 1:1s and pipeline meetings.
 */
export function buildRundown(accounts, S, { demo = false } = {}) {
  accounts = accounts.map((a, i) => ({ ...a, rank: i + 1 }));
  const count = s => accounts.filter(a => a.s === s).length;
  const sum = (list, k) => list.reduce((n, a) => n + ((a[k] && a[k].amount) || 0), 0);
  const chased = h => accounts.filter(a => a.s === 'amber' && heat(a, S) === h);
  const won = accounts.filter(a => a.s === 'won');
  return {
    demo, solo: S.hunting === 'solo',
    total: accounts.length, won: won.length, amber: count('amber'), red: count('red'), lost: count('lost'), grey: count('grey'),
    hot: chased('hot'), pursuit: chased(''), cold: chased('cold'),
    next: accounts.find(a => a.s === 'red' || heat(a, S) === 'cold') || null, // the most important whale that needs someone
    pipe: money(sum(accounts.filter(a => a.s === 'amber'), 'deal'), S.currency) || S.currency + '0',
    wonAmt: money(sum(won, 'won'), S.currency) || S.currency + '0',
    lastWin: won.filter(a => a.won && (a.won.name || a.won.amount)).sort((x, y) => (y.won.date || 0) - (x.won.date || 0))[0] || null
  };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- the Slack message ----------
// Four messages, each with one job:
//   dailyToSlack  - today's hunt: hot whales, whales in pursuit, whales getting away, and who's on each
//   statusToSlack - crew status: how many whales on the list are won, being contacted, not contacted
//   winToSlack    - a deal was won: an animated harpoon strike, the whale, the deal and the captain who landed it
//   lossToSlack   - a deal was lost: the whale swims off, and why
// Won and lost both say why. If nobody has said yet, the message asks the deal's owner. reasonToSlack passes their answer on.
// Slack folds a coloured block behind "Show more" once it has 5 line breaks or 700 characters, so every block stays under that.
// Colour bars match the board: violet for Harpoon, then each part in its status colour.
const BAR = { harpoon: '#6E3BD8', won: '#178A4C', lost: '#56627A', red: '#D23B3B', hot: '#E8591C', cold: '#2F86C9', amber: '#F2B33D' };
// Whale pictures sit in the text like emoji. They're hosted, so nobody has to upload an emoji to their Slack.
const PICS = 'https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/icons/';
const pic = (name, alt) => ({ type: 'image', image_url: `${PICS}${name}.png`, alt_text: alt });
const md = text => ({ type: 'mrkdwn', text });
const section = text => ({ type: 'section', text: md(text.slice(0, 2900)) });

const LINES = 3; // whales per block: a heading, 3 whales and "and 2 more" never folds
const clip = (t, n = 60) => t.length > n ? t.slice(0, n - 1) + '…' : t;
const nm = (t, n) => esc(clip(String(t || ''), n));
const att = (color, ...blocks) => ({ color, blocks });
const header = text => [{ type: 'header', text: { type: 'plain_text', text: clip(text, 140), emoji: true } }];
const boardLink = () => att(BAR.harpoon, { type: 'context', elements: [pic('whale-emoji', 'Harpoon whale'), md(`<${HARPOON_LINK}|*Open Harpoon*>`)] });
const plainLink = `<${HARPOON_LINK}|Open Harpoon>`;
const whales = n => `${n} whale${n === 1 ? '' : 's'}`;
/**
 * Who's really on this whale: the people logging its emails, calls and meetings, busiest first.
 * The account owner isn't always the one doing the work, so they're only named when nobody has logged anything.
 */
export const huntersOf = a => a.team && a.team.length ? a.team : a.owner ? [a.owner] : [];

/** Turns a touch log into that list of people: most touches first, then the most recent. */
export function teamOf(log) {
  const by = {};
  (log || []).forEach(x => { if (!x.who || x.mk) return; const p = by[x.who] ||= { who: x.who, n: 0, ts: 0 }; p.n++; p.ts = Math.max(p.ts, x.ts || 0); });
  return Object.values(by).sort((a, b) => b.n - a.n || b.ts - a.ts).map(p => p.who);
}

/** "Jess", "Jess and Tom", "Jess, Tom and Sam". With more than three, "Jess, Tom and the crew". */
export const nameList = list => { const l = list.length > 3 ? [...list.slice(0, 2), 'the crew'] : list; return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || ''; };

/** The owner's name, or a real @-mention when we have their Slack ID. */
function crewName(owner, S, tag) {
  const id = tag && S.mentions && S.slackIds && S.slackIds[owner];
  return id ? `<@${id}>` : nm(owner, 40);
}

/** Today's hunt: only the whales someone is chasing, with the people on it next to each. */
export function dailyToSlack(r, S) {
  const title = `${r.solo ? 'Ahoy Captain!' : 'Ahoy crew!'} Today's hunt${r.demo ? ' (demo data)' : ''}`;
  const line = (a, cold) => [`*${nm(a.name)}*`, r.solo ? '' : nameList(huntersOf(a).map(o => crewName(o, S, cold))) || 'no owner yet', cold && a.last != null ? `${a.last} days quiet` : ''].filter(Boolean).join(' · ');
  const groups = [['hot', '🔥 *Hot whales*', r.hot, 'hot'], ['amber', '⛵ *In pursuit*', r.pursuit, 'in pursuit'], ['cold', '🥶 *Getting away*', r.cold, 'getting away']]
    .filter(g => g[2].length)
    .map(([bar, head, list, short]) => ({ bar, short: `${list.length} ${short}`, text: [head, ...list.slice(0, LINES).map(a => line(a, bar === 'cold')), list.length > LINES ? `and ${list.length - LINES} more on the board` : ''].filter(Boolean).join('\n') }));
  const quiet = !groups.length; // nothing to report: the scheduled message is skipped, you can still see and send it yourself
  if (quiet) groups.push({ bar: 'harpoon', short: 'calm seas', text: '🌊 *Calm seas today.* Perfect weather for whale spotting.' });
  return {
    quiet, text: `${title}: ${groups.map(g => g.short).join(', ')}`, blocks: header(title),
    attachments: [...groups.map(g => att(BAR[g.bar], section(g.text))), boardLink()],
    plain: [`*${title}*`, ...groups.map(g => '\n' + g.text), '\n' + plainLink].join('\n')
  };
}

/** A line about the catch. It changes from week to week, and stays the same all week so the preview matches. */
function spoils(r, now) {
  const w = Math.floor(now / 604800000);
  const say = r.won ? [`${whales(r.won)} in the hold. Drinks are on the captain.`, `${whales(r.won)} landed. The seagulls are impressed.`, `${whales(r.won)} caught, and only slightly seasick.`]
    : r.amber ? ['Nets still empty, but something big is circling.', 'No catch yet. The cook is getting nervous.']
    : ['Still in the harbour. Cast off, crew!'];
  return say[w % say.length];
}

/** Crew status: the whole target list in one line of numbers. They always add up to the total. */
export function statusToSlack(r, S, now = Date.now()) {
  const title = `${r.solo ? "Captain's log" : 'Crew status'}: the spoils so far${r.demo ? ' (demo data)' : ''}`;
  const total = `*${whales(r.total)}* on the target list`;
  const tally = [];
  if (r.won) tally.push(pic('whale-won', 'Green whale'), md(`*${r.won}* won`));
  if (r.amber) tally.push(pic('whale-amber', 'Amber whale'), md(`*${r.amber}* being contacted`));
  if (r.red) tally.push(pic('whale-red', 'Red whale'), md(`*${r.red}* not contacted`));
  if (r.lost) tally.push(pic('whale-lost', 'Slate whale'), md(`*${r.lost}* lost`));
  if (r.grey) tally.push(md(`*${r.grey}* not linked`));
  const counts = [r.won && `${r.won} won`, r.amber && `${r.amber} being contacted`, r.red && `${r.red} not contacted`, r.lost && `${r.lost} lost`, r.grey && `${r.grey} not linked`].filter(Boolean);
  const cash = r.solo ? `💰 *${esc(r.pipe)}* open pipeline · *${esc(r.wonAmt)}* won` : '';
  const joke = spoils(r, now);
  return {
    text: `${title}. ${whales(r.total)} on the target list${counts.length ? ': ' + counts.join(', ') : ''}.`, blocks: header(title),
    attachments: [att(BAR.harpoon, ...[section(total), tally.length ? { type: 'context', elements: tally } : null, section(cash ? `${cash}\n${joke}` : joke)].filter(Boolean)), boardLink()],
    plain: [`*${title}*`, '', total, counts.join(' · '), cash, joke, '\n' + plainLink].filter((x, i) => x || i === 1).join('\n')
  };
}

// The bigger the whale, the bigger the show. Each has its own animated picture in icons/, which already says "has been harpooned",
// so the words around it only add what's new: who landed it, which whale, what it's worth.
const landed = (w, who, solo) => `${solo ? 'Your' : who ? `${who}'s` : 'The'} harpoon has landed!`;
const SHOWS = [
  { upTo: 1, pic: 'win-moby', alt: 'Moby Dick has been harpooned!', title: (...a) => `All hands on deck! ${landed(...a)}`,
    end: ['🍻 The captain\'s taking the whole crew out for this one.', '🏴‍☠️ *We have the ultimate bounty. Huzzah, crew!*'],
    soloEnd: ['🍻 Drinks are on you, Captain. You\'ve earned them.', '🏴‍☠️ *You have the ultimate bounty. Huzzah!*'] },
  { upTo: 9, pic: 'win-big', alt: 'The big one we wanted has been harpooned!', named: true, title: (w, who, solo) => solo ? `Big one! You've harpooned ${w}!` : `Big one! ${w}, has been harpooned${who ? ` by ${who}` : ''}!` },
  { upTo: Infinity, pic: 'win', alt: 'Whale has been harpooned!', title: landed }
];

/** The "why" line under a won or lost deal: the reason if there is one, otherwise a question for the deal's owner. */
function whyLine(w, S, won) {
  if (w.reason) return `💬 *${won ? 'Why we won it' : 'Why it got away'}:* ${nm(w.reason, 300)}`;
  if (w.ask === false) return '';
  const who = S.hunting === 'solo' || !w.owner ? '' : crewName(w.owner, S, true), q = won ? 'what won it?' : 'what happened?';
  return `💬 ${who ? `${who}, ${q}` : q[0].toUpperCase() + q.slice(1)} <${HARPOON_LINK}|*Add the reason*>`;
}

/** A deal was won. w = { name, deal, amount, team, owner, rank, reason, ask }. team = who logged the touches. No rank = the standard show. ask: false = don't ask why. */
export function winToSlack(w, S, { demo = false } = {}) {
  const solo = S.hunting === 'solo', crew = huntersOf(w), show = SHOWS.find(x => (w.rank || Infinity) <= x.upTo);
  const place = w.rank ? `, #${w.rank} on the list` : '';
  const said = show.title(clip(String(w.name || ''), 50) + place, nameList(crew.map(o => clip(o, 30))), solo);
  const title = said + (demo ? ' (demo data)' : '');
  const cash = w.amount ? `*${esc(money(w.amount, S.currency))}*` : '';
  // A Slack title can't tag anyone, so the real @-mentions go on the deal line.
  const tag = solo ? '' : crew.filter(o => S.mentions && S.slackIds && S.slackIds[o]).slice(0, 5).map(o => crewName(o, S, true)).join(' ');
  const deal = [cash, nm(w.deal), tag].filter(Boolean).join(' · ');
  const why = whyLine(w, S, true);
  const lines = [show.named ? '' : `*${nm(w.name)}*${place}`, deal && `💰 ${deal}`, ...((solo ? show.soloEnd : show.end) || [])].filter(Boolean);
  return {
    text: `${esc(title)}${show.named ? '' : ` ${nm(w.name)}${place}`}${w.amount ? ` · ${esc(money(w.amount, S.currency))}` : ''}`,
    blocks: [...header(title), { type: 'image', image_url: `${PICS}${show.pic}.gif`, alt_text: show.alt }],
    attachments: [lines.length ? att(BAR.won, section(lines.join('\n'))) : null, why ? att(BAR.won, section(why)) : null, boardLink()].filter(Boolean),
    plain: [`*${esc(title)}*`, '', ...lines, why, '\n' + plainLink].filter((x, i) => x || i === 1).join('\n')
  };
}

/** A deal was lost. Same shape as a win, but calmer: no one's name in the title. */
export function lossToSlack(w, S, { demo = false } = {}) {
  const title = `${clip(String(w.name || 'A whale'), 50)}${w.rank ? `, #${w.rank} on the list,` : ''} got away${demo ? ' (demo data)' : ''}`;
  const deal = [w.amount ? `*${esc(money(w.amount, S.currency))}*` : '', nm(w.deal), S.hunting === 'solo' || !w.owner ? '' : nm(w.owner, 40)].filter(Boolean).join(' · ');
  const why = whyLine(w, S, false);
  return {
    text: `${esc(title)}${w.amount ? ` · ${esc(money(w.amount, S.currency))}` : ''}`,
    blocks: [...header(title), { type: 'image', image_url: `${PICS}lost.gif`, alt_text: 'The whale got away' }],
    attachments: [deal ? att(BAR.lost, section(deal)) : null, why ? att(BAR.lost, section(why)) : null, boardLink()].filter(Boolean),
    plain: [`*${esc(title)}*`, '', deal, why, '\n' + plainLink].filter((x, i) => x || i === 1).join('\n')
  };
}

/** Someone just said why. One short line, so the whole channel can see it. */
export function reasonToSlack(w, S) {
  const head = `${w.more ? 'More on why' : 'Why'} ${w.won ? 'we won' : 'we lost'} ${clip(String(w.name || ''), 50)}`, line = `“${nm(w.reason, 300)}”${w.by && S.hunting !== 'solo' ? ` · ${nm(w.by, 40)}` : ''}`;
  return { text: `${esc(head)}: ${nm(w.reason, 300)}`, plain: `*${esc(head)}*\n${line}`,
    blocks: [{ type: 'context', elements: [pic(w.won ? 'whale-won' : 'whale-lost', 'Whale'), md(`*${esc(head)}*`)] }], attachments: [att(w.won ? BAR.won : BAR.lost, section(line))] };
}

/** The first message, sent when Slack is connected. */
export function helloSlack() {
  const line = 'Harpoon is aboard! Your target account updates will land in this channel.';
  return { text: `Ahoy! ${line}`, plain: `Ahoy! ${line}`, blocks: [{ type: 'header', text: { type: 'plain_text', text: 'Ahoy crew!', emoji: true } }],
    attachments: [{ color: BAR.harpoon, blocks: [{ type: 'context', elements: [pic('whale-emoji', 'Harpoon whale'), md(line)] }] }] };
}

/** Draws that same message as a web page, for the Share preview. `ids` turns Slack member IDs back into names. */
export function slackToHTML(msg, ids = {}) {
  const line = s => s.replace(/<@([^>]+)>/g, (_, id) => `<span class="mention">@${esc(ids[id] || id)}</span>`)
    .replace(/<(https:[^|>]+)\|([^>]+)>/g, '<a href="$1" target="_blank" rel="noopener">$2</a>')
    .replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  const el = e => e.type === 'image' ? `<img src="icons/${e.image_url.split('/').pop()}" alt="${esc(e.alt_text)}">` : `<span>${line(e.text)}</span>`;
  const block = b => b.type === 'header' ? `<div class="sl-h">${esc(b.text.text)}</div>`
    : b.type === 'context' ? `<div class="sl-c">${b.elements.map(el).join('')}</div>` : b.type === 'image' ? `<div class="sl-i">${el(b)}</div>` : `<div class="sl-s">${line(b.text.text)}</div>`;
  return msg.blocks.map(block).join('') + msg.attachments.map(a => `<div class="sl-a" style="--bar:${a.color}">${a.blocks.map(block).join('')}</div>`).join('');
}

/** The plain version without Slack's own marks, for emails and Teams. */
export const plainText = msg => msg.plain.replace(/<@[^>]+> /g, '').replace(/<(https:[^|>]+)\|([^>]+)>/g, '$2 $1').replace(/\*/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// ---------- the schedule ----------

// schedule = { daily: true | false, status: 'weekly' | 'fortnightly' | 'monthly' | 'off', time: '09:00', since: '2027-01-04' }
// since = the Monday an every-2-weeks crew status starts from, so it keeps to the same Mondays.

const dayNo = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; // whole days, so clock changes can't shift the count
function onWeek(d, since) { const [y, m, day] = String(since || '2026-01-05').split('-').map(Number); return Math.round((dayNo(d) - dayNo(new Date(y, m - 1, day))) / 7) % 2 === 0; }

/** Which messages go out on that day: 'status' (every Monday, every other Monday, or the first Monday of the month) and 'daily' (Monday to Friday). */
export function dueKinds(schedule, at) {
  const d = new Date(at), wd = d.getDay(); // 0 Sun .. 6 Sat
  const status = wd === 1 && (schedule.status === 'weekly' || (schedule.status === 'fortnightly' && onWeek(d, schedule.since)) || (schedule.status === 'monthly' && d.getDate() <= 7));
  return [status && 'status', schedule.daily && wd >= 1 && wd <= 5 && 'daily'].filter(Boolean);
}

/** Next send time (ms) after `from`, or null when nothing is scheduled. */
export function nextDue(schedule, from = Date.now()) {
  if (!scheduleOn(schedule)) return null;
  const [hh, mm] = String(schedule.time || '09:00').split(':').map(Number);
  for (let i = 0; i < 40; i++) {
    const d = new Date(from);
    d.setDate(d.getDate() + i);
    d.setHours(hh || 0, mm || 0, 0, 0);
    if (d.getTime() > from && dueKinds(schedule, d).length) return d.getTime();
  }
  return null;
}

export const scheduleOn = s => !!s && (!!s.daily || ['weekly', 'fortnightly', 'monthly'].includes(s.status));

/** Picking every 2 weeks starts on the next Monday that a message could go out. */
export function fortnightFrom(time, from = Date.now()) {
  const d = new Date(nextDue({ daily: false, status: 'weekly', time }, from)), two = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

// ---------- what changed: the toolbar badge and the tag on a tile ----------
// A whale "changes" when its colour changes (won / being contacted / not contacted / not linked),
// it heats up 🔥 or gets cold 🥶, or its deal moves to another stage.
// Changes stay until you've seen them (hover the tile, or "Mark all seen").

export const stateOf = (a, S) => ({ s: a.s, h: heat(a, S) || '', d: a.s === 'amber' && a.deal ? a.deal.stage : '' });
const same = (x, y) => x && y && x.s === y.s && x.h === y.h && (x.d || '') === (y.d || '');

/**
 * Compares the whales now with what Harpoon last saw.
 * watch = { seen: { key: {s, h, d} }, changes: { key: { from, to, at } } }. Returns the new watch.
 * A whale seen for the first time is just remembered, so adding 100 whales doesn't light up 100 tags.
 */
export function trackChanges(accounts, watch = {}, S, now = Date.now()) {
  const seen = { ...(watch.seen || {}) }, changes = { ...(watch.changes || {}) };
  const keys = new Set(accounts.map(a => a.key));
  for (const a of accounts) {
    const cur = stateOf(a, S), prev = seen[a.key];
    seen[a.key] = cur;
    if (!prev) continue;
    if (prev.d === undefined) prev.d = cur.d; // remembered before Harpoon tracked deal stages: don't call that a move
    if (same(prev, cur)) continue;
    const moved = cur.s === 'amber' && prev.s === 'amber' && cur.d && prev.d !== cur.d;
    const worthIt = prev.s !== cur.s || (cur.h && cur.h !== prev.h) || moved; // cooling back to normal isn't news
    if (!worthIt) continue;
    const from = changes[a.key] ? changes[a.key].from : prev;
    if (same(from, cur)) delete changes[a.key]; // changed and changed back: nothing to tell
    else changes[a.key] = { from, to: cur, at: now };
  }
  Object.keys(seen).forEach(k => { if (!keys.has(k)) delete seen[k]; });
  Object.keys(changes).forEach(k => { if (!keys.has(k)) delete changes[k]; });
  return { seen, changes };
}

/** What kind of change it is, most important first. */
export function changeKind(c) {
  if (!c) return '';
  const { from, to } = c;
  if (to.s === 'won' && from.s !== 'won') return 'won';
  if (to.s === 'lost' && from.s !== 'lost') return 'lost';
  if (from.s === 'red' && to.s === 'amber') return 'contacted';
  if (from.s !== to.s) return to.s === 'red' ? 'uncontacted' : to.s === 'grey' ? 'unlinked' : 'contacted';
  if (to.h === 'hot' && from.h !== 'hot') return 'hot';
  if (to.h === 'cold' && from.h !== 'cold') return 'cold';
  if (to.d && from.d !== to.d) return 'stage';
  return 'changed';
}

/** The short label on the tile's tag. */
export function changeTag(c) {
  const k = changeKind(c);
  return { won: '🏆 Deal won!', lost: '🌊 Got away', contacted: c && c.from.s === 'red' ? '👋 First contact' : '🔭 Back on the hunt', uncontacted: 'Not contacted', unlinked: 'Unlinked',
    hot: '🔥 Heating up', cold: '🥶 Getting cold', stage: `Moved to ${c && c.to.d}`, changed: 'Changed' }[k] || '';
}

/** The fuller line in the hover card. */
export function describeChange(c, a, cur = '£') {
  const k = changeKind(c);
  if (!k) return '';
  const { from, to } = c;
  if (k === 'won') return `🏆 Deal won${a && a.won && a.won.amount ? ': ' + money(a.won.amount, cur) : ''}! Harpoon struck true.`;
  if (k === 'lost') return `🌊 Deal lost${a && a.lost && a.lost.amount ? ': ' + money(a.lost.amount, cur) : ''}`;
  if (k === 'contacted') return from.s === 'red' ? '👋 First contact made: now being contacted' : `Now ${LABEL[to.s].toLowerCase()}`;
  if (k === 'uncontacted') return 'Back to not contacted';
  if (k === 'unlinked') return 'No longer linked to HubSpot';
  if (k === 'hot') return '🔥 Heating up: lots of contact lately';
  if (k === 'cold') return `🥶 Getting cold${a && a.last != null ? `: ${a.last} days since the last touch` : ''}`;
  if (k === 'stage') return `Moved to ${to.d}${from.d ? ` (from ${from.d})` : ''}`;
  return 'Changed';
}
