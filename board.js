// Harpoon board page.
import * as store from './lib/store.js';
import { IS_EXT } from './lib/store.js';
import { logoSVG } from './lib/logo.js';
import { demoAccounts, demoSearch, demoTargetAccounts, demoWatch } from './lib/demo.js';
import { CAP, LABEL, huntersOf, nameList, heat, money, moneyFull, ago, daysSince, buildRundown, dailyToSlack, statusToSlack, winToSlack, lossToSlack, reasonToSlack, helloSlack, slackToHTML, plainText, nextDue, scheduleOn, fortnightFrom, trackChanges, describeChange, changeTag, changeKind, stateOf } from './lib/model.js';
import * as hubspot from './lib/hubspot.js';
import { canSignIn, startHubSpotSignIn, forgetSignIn } from './lib/hubspot-login.js';
import { sendSlack, startSlackSignIn, findInSlack, FIND_PEOPLE } from './lib/slack.js';
import { drawSnapshot, snapshotBlob } from './lib/snapshot.js';
import { FACES, DEMO_TITLES, DEMO_FACES, rankFromTitle, dealFaces, initials, portrait } from './lib/crew.js';
import { HUBSPOT_STAGES, manualAccounts, manualDeal, newManualKey } from './lib/manual.js';
import { readLogo, tidyLogo } from './lib/logos.js';
import { startClaude } from './lib/claude-preview.js';
import { ADD_TO_CLAUDE, CLAUDE_ADDRESS } from './lib/claude.js';
import { pinNotes, shutNote } from './lib/claude-notes.js';
import { REASONS, reasonFor, notesFor, closedDeals, tally, unanswered, reasonText, fullReason } from './lib/reasons.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOGT = { email: '✉️ Email', call: '📞 Call', meeting: '🤝 Meeting', form: '📝 Form filled in', mailclick: '📰 Clicked a marketing email', mailopen: '📬 Opened a marketing email', ad: '📣 Clicked an ad', social: '💬 Clicked a social post', visit: '👀 Visited the website' };
// forms say which one: "Webinar sign-up" beats "Form filled in"
const logText = x => x.type === 'form' && x.what ? `📝 ${esc(x.what.length > 60 ? x.what.slice(0, 59) + '…' : x.what)}` : LOGT[x.type] || esc(x.type);
const HEAT = { hot: '🔥', cold: '🥶', '': '' };
const REPO = 'https://github.com/georgepohl2-design/harpoon-for-hubspot-sales';
// Feedback goes to a Google Form: no account needed, and an email only if they want to hear back.
// Until the form's link is pasted here, feedback falls back to GitHub.
const FEEDBACK_FORM = '';

let S;                 // settings
let mode = 'demo';     // 'demo' | 'live' (HubSpot) | 'manual' (no CRM)
let accounts = [];
let titles = {};         // person -> job title from HubSpot, for their rank
let targets = [];      // live: [{ key, id, name }]
let sandbox = IS_EXT && sessionStorage.getItem('sandbox') === '1'; // practising on the demo whales in this tab; the real ones carry on untouched
let claudeLink = null, claudeNotes = {}; // the real link to Claude (lib/claude.js does the talking), and its notes on your whales
// The sandbox has a pretend Claude, to practise on.
const CLAUDE_PREVIEW = true, claudePage = !IS_EXT && new URLSearchParams(location.search).has('claude');
let claude = null;
let demoState = {};    // demo: { removed, added, links }
let manualList = [];   // manual: [{ key, name, s, owner, amount, stage, wonAt }], in priority order
let warnings = [], errorMsg = '', lastUpdated = null, refreshing = false, notifyState = {};
let filter = 'all', query = '';
let reasons = {};      // deal id -> { group, text, by, at }: why it was won or lost, when HubSpot doesn't say
const reasonsNow = () => mode === 'demo' ? demoState.reasons || {} : reasons;
let notes = {};        // deal id -> [{ text, by, at, won }]: what people have added to the reason
const notesNow = () => mode === 'demo' ? demoState.notes || {} : notes;
let watch = { seen: {}, changes: {} }; // what changed since you last looked (see trackChanges)

// ---------- start ----------
init();

async function init() {
  S = await store.loadSettings();
  document.body.dataset.skin = S.skin;
  paintLogos();
  bind();
  await load();
  render();
  if (mode === 'live') refresh().then(askWhy);
  if (IS_EXT) { setInterval(askClaude, 15000); addEventListener('focus', askClaude); document.addEventListener('visibilitychange', askClaude); askClaude(); addEventListener('resize', () => { shutNote(); clearTimeout(pinT); pinT = setTimeout(pinClaude, 200); }); }
  if (IS_EXT && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((ch) => {
      if (ch.slackLink && ch.slackLink.newValue) slackLinked(ch.slackLink.newValue); // back from Add to Slack
      if (ch.hsLink && ch.hsLink.newValue) hubspotLinked(ch.hsLink.newValue); // back from Connect HubSpot
      if (ch.claudeLink) claudeLinked(ch.claudeLink.newValue, ch.claudeLink.oldValue);
      if (ch.claudeNotes && !sandbox) { claudeNotes = ch.claudeNotes.newValue || {}; pinClaude(); }
      if (ch.claudeDid && ch.claudeDid.newValue) claudeDid(ch.claudeDid.newValue, ch);
      if (ch.notify) { notifyState = ch.notify.newValue || {}; renderBanners(); }
      if (mode !== 'live') return;
      const c = ch.cache && ch.cache.newValue;
      if (c && c.accounts && !refreshing && c.at > lastUpdated) { // the background check has fresher whales: show them, in the board's own order
        const byKey = Object.fromEntries([...accounts, ...c.accounts].map(a => [a.key, a]));
        accounts = targets.map(t => byKey[t.key]).filter(Boolean); warnings = c.warnings || []; lastUpdated = c.at;
      }
      if (ch.watch) watch = ch.watch.newValue || { seen: {}, changes: {} };
      if (c || ch.watch) render();
      if (c && !refreshing) readLogos();
      if (c && !refreshing) askWhy(); // a deal just closed while the board was open
    });
  }
}

function paintLogos() {
  document.querySelectorAll('.js-logo').forEach(el => { el.innerHTML = logoSVG(false, 'aria-hidden="true"'); });
}

async function load() {
  ({ notify: notifyState = {}, reasons = {}, notes = {}, claudeLink = null, claudeNotes = {} } = await store.get(['notify', 'reasons', 'notes', 'claudeLink', 'claudeNotes']));
  { const { logos: kept = {} } = await store.get('logos'); logos = { own: kept.own || {}, seen: kept.seen || {} }; }
  sandbox = sandbox && (!!S.token || S.source === 'manual'); // nothing of your own yet: it's the demo anyway
  document.body.classList.toggle('manual', S.source === 'manual' && !sandbox);
  if (S.source === 'manual' && !sandbox) {
    mode = 'manual';
    ({ manual: manualList = [] } = await store.get('manual'));
    accounts = manualAccounts(manualList, S);
    ({ watch = { seen: {}, changes: {} } } = await store.get('watch'));
    watch = trackChanges(accounts, watch, S);
    warnings = []; errorMsg = ''; lastUpdated = Date.now();
  } else if (S.token && IS_EXT && !sandbox) {
    mode = 'live';
    ({ targets = [] } = await store.get('targets'));
    const { cache } = await store.get('cache');
    if (cache && cache.accounts) {
      const byKey = Object.fromEntries(cache.accounts.map(a => [a.key, a]));
      accounts = targets.map(t => byKey[t.key]).filter(Boolean);
      warnings = cache.warnings || []; titles = cache.titles || {}; lastUpdated = cache.at;
    } else accounts = [];
    ({ watch = { seen: {}, changes: {} } } = await store.get('watch'));
    if (accounts.length && !Object.keys(watch.seen || {}).length) { watch = trackChanges(accounts, {}, S); await store.set({ watch }); }
  } else {
    mode = 'demo'; warnings = []; errorMsg = '';
    ({ demo: demoState = {} } = await store.get('demo'));
    accounts = demoAccounts(demoState);
    watch = demoWatch(accounts, demoState, a => stateOf(a, S));
    lastUpdated = Date.now();
  }
}

async function refresh() {
  if (mode !== 'live' || refreshing) return;
  refreshing = true; errorMsg = ''; renderStatus();
  let again = false;
  try {
    const r = await hubspot.refresh(S.token, targets.slice());
    if (mode !== 'live') return; // switched to manual or disconnected while HubSpot was answering
    // the list may have changed meanwhile (added, thrown back, re-ranked): the list on the board wins
    titles = r.titles || {};
    const byKey = Object.fromEntries(r.accounts.map(a => [a.key, a]));
    accounts = targets.map(t => byKey[t.key]).filter(Boolean); warnings = r.warnings; lastUpdated = Date.now();
    again = accounts.length < targets.length; // whales added since: go back for them
    const { watch: stored } = await store.get('watch');
    watch = trackChanges(accounts, stored || watch, S);
    await store.set({ cache: { at: lastUpdated, accounts, warnings, portal: r.portal, titles }, watch });
  } catch (e) {
    if (mode === 'live') errorMsg = e.message || String(e);
  } finally {
    refreshing = false;
    render();
    badge();
    readLogos(); matchCrew();
  }
  if (again) await refresh();
}

function badge() {
  if (!IS_EXT || sandbox) return; // the toolbar number is about your own whales
  try { chrome.runtime.sendMessage({ type: 'badge', count: Object.keys(watch.changes || {}).length }); } catch { /* ignore */ }
}

// You've seen what changed on this whale: drop its dot, and take it off the toolbar count.
async function markSeen(keys) {
  keys = [].concat(keys).filter(k => watch.changes && watch.changes[k]);
  if (!keys.length) return;
  if (mode === 'demo') { demoState.seenChanges = [...new Set([...(demoState.seenChanges || []), ...keys])]; await saveDemo(); }
  else { keys.forEach(k => delete watch.changes[k]); await store.set({ watch }); }
  keys.forEach(k => { const tw = document.querySelector(`.tw[data-key="${CSS.escape(k)}"] .chg`); if (tw) tw.remove(); });
  renderBanners(); badge();
}

async function saveDemo() { await store.set({ demo: demoState }); accounts = demoAccounts(demoState); watch = demoWatch(accounts, demoState, a => stateOf(a, S)); }
async function saveTargets() { await store.set({ targets }); }
// manual mode: save the list (in board order), rebuild the whales, and note what changed (so a win still gets its confetti)
async function saveManual() {
  accounts = manualAccounts(manualList, S);
  watch = trackChanges(accounts, watch, S);
  await store.set({ manual: manualList, watch });
}
async function saveS() { await store.saveSettings(S); }

// ---------- render ----------
function render() {
  feedbackLinks(); dealt = null; $('coName').textContent = S.company || ''; $('coName').hidden = !S.company;
  accounts.forEach((a, i) => { a.rank = i + 1; }); // the list order is the priority order: #1 matters most
  renderOnboard();
  renderBanners();
  renderStats();
  renderBoard();
  renderLog();
  renderStatus();
  $('legend').textContent = mode === 'manual'
    ? "🔥 Hot: you're talking to them a lot. 🥶 Getting cold: you've been in touch, but they've gone quiet. Click a whale to change it."
    : `🔥 Hot: ${S.hotTouches}+ touches and a touch in the last ${S.hotDays} days. 🥶 Getting cold: no touch for ${S.coldDays}+ days. Change these in Settings.`;
  document.querySelectorAll('#sortSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sort === (S.sort || 'rank')));
  document.querySelectorAll('#viewSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === S.view));
  const show = CLAUDE_PREVIEW && (sandbox || claudePage);
  if (show && !claude) claude = startClaude({ fake: claudePage }); else if (!show && claude) { claude.off(); claude = null; }
}

// ---------- Claude ----------
let pinT = 0;
const mine = () => !sandbox && (mode === 'live' || mode === 'manual');
const pinClaude = () => pinNotes(mine() ? accounts : [], mine() ? claudeNotes : {}, async key => { delete claudeNotes[key]; await store.set({ claudeNotes }); });
// while the board is on screen: anything new from Claude? (nothing happens unless it's linked)
function askClaude() { if (claudeLink && document.visibilityState === 'visible') chrome.runtime.sendMessage({ type: 'claude-sync' }).catch(() => {}); }
function claudeLinked(now, before) {
  claudeLink = now || null; if (!!now === !!before) { if ($('settingsDlg').open) drawConns(); return; }
  if (!now) claudeNotes = {};
  renderOnboard(); pinClaude(); drawConns($('settingsDlg').open);
  if (now) { if ($('claudeDlg').open) $('claudeDlg').close(); say('Claude is aboard! Ask it about your whales, in your Claude chat.'); }
}
async function claudeDid(did, ch) {
  if (did.note) return say(`Claude left a note on ${did.note}.`);
  if (mode === 'live' && ch.targets) { targets = ch.targets.newValue || []; const by = Object.fromEntries(accounts.map(a => [a.key, a])); accounts = targets.map(t => by[t.key]).filter(Boolean); render(); }
  else if (mode === 'manual' && ch.manual) { await load(); render(); }
  say(`Claude added ${did.added.length === 1 ? did.added[0] : did.added.length + ' whales'}. Welcome aboard!`);
}
function openClaude(first) {
  if (!IS_EXT) return say('This is the online demo. Linking Claude works in the Chrome extension.');
  if (claudeLink) return window.open('https://claude.ai/new', '_blank', 'noopener');
  if (!S.token && S.source !== 'manual') return say('First your board, Captain: connect HubSpot, or go manual.');
  if (sandbox) return; // the sandbox has its own
  $('clSkipIt').hidden = !first; $('claudeDlg').showModal();
}

// ---------- welcome, Captain: a few steps to get started ----------
function renderOnboard() {
  const el = $('onboard');
  const solo = S.hunting === 'solo';
  const steps = [
    mode === 'manual'
      ? { done: true, title: 'Going manual', text: 'No CRM needed: you set each whale\'s status, owner and deal on the board. Connect HubSpot any time in Settings.' }
      : { done: mode === 'live', title: 'Connect your HubSpot CRM', logo: 'hubspot', open: 'hubspot', btn: 'Connect HubSpot', manual: true,
          text: canSignIn ? 'Press the button and pick your HubSpot account. Harpoon is new, so HubSpot may warn that it hasn\'t reviewed it yet. It\'s read-only: Harpoon never changes anything.'
              : solo ? "Paste a read-only key. Not a HubSpot admin? Ask yours to make you one. It takes them 2 minutes."
                     : 'Paste a read-only key, about 2 minutes. Harpoon never changes anything in HubSpot.' },
    solo
      ? { done: (!!S.webhook && scheduleOn(S.schedule)) || !!S.slackSkipped, optional: true, skipped: !S.webhook, skip: true, title: 'Set up your Slack recap', logo: 'slack', open: 'slack', btn: S.webhook ? 'Pick a time' : 'Add to Slack',
          text: 'Your whales each weekday, and your pipeline and wins every Monday. Pick yourself, or a channel your sales manager or CRO reads, and press Allow.' }
      : { done: !!S.webhook && scheduleOn(S.schedule), title: 'Set up your Slack messages', logo: 'slack', open: 'slack', btn: S.webhook ? 'Pick a time' : 'Add to Slack',
          text: 'Pick a channel, press Allow. Your crew gets the hunt every weekday, and a celebration when a deal is won. Change it any time.' },
    { done: !!claudeLink || !!S.claudeSkipped, optional: true, skipped: !claudeLink, title: 'Link your Claude', logo: 'claude', open: 'claude', btn: 'Link Claude',
      text: 'Then ask Claude about your whales, in your own Claude chat.' },
    { done: (mode === 'live' && targets.length > 0) || (mode === 'manual' && accounts.length > 0), title: 'Add your target accounts', open: 'add', btn: 'Add whales',
      text: solo ? "Your own whales: the accounts you're going after. 100 is the limit, but we recommend starting with 20."
                 : 'Whales, we call them. 100 is the limit, but we recommend starting with 20.' }
  ];
  const n = steps.filter(x => x.done).length;
  const all = n === steps.length;
  // Harpoon doesn't work without HubSpot, Slack and whales, so the panel only goes once those are done and it's closed
  // (Claude is optional, and so is the Slack recap when it's just you)
  const hide = sandbox || (S.welcomeHidden && steps.every(x => x.done || x.optional)) || new URLSearchParams(location.search).has('cover');
  el.hidden = hide;
  if (hide) return;
  const now = steps.findIndex(x => !x.done);
  el.innerHTML = `
    ${all ? '<button class="ob-x" type="button" data-ob="hide">Close</button>' : ''}
    <div class="ob-head">
      <div class="ob-txt">
        <h2>${all ? 'All hands on deck, Captain! 🎉' : 'Welcome to Harpoon, Captain!'}</h2>
        <p>${all ? (solo ? "You're all set. Your whales are on the board, ready for your next pipeline meeting." : "You're all set. Your whales are on the board and the crew gets briefed in Slack.")
                 : `Four steps and you're hunting. It's free.${mode === 'demo' ? ' Until then, these are demo whales (no real whales were harmed).' : ''}`}</p>
        <div class="ob-who" role="group" aria-label="Who is Harpoon for?"><span>Setting up for</span>
          <button type="button" class="chip" data-who="team" aria-pressed="${!solo}">👥 My team</button>
          <button type="button" class="chip" data-who="solo" aria-pressed="${solo}">🙋 Just me (SDR, BDR, AE)</button>
        </div>
      </div>
      <div class="ob-prog"><span>${n} of ${steps.length} done</span><div class="ob-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${steps.length}" aria-valuenow="${n}" aria-label="Getting started"><i style="--p:${Math.round(n / steps.length * 100)}%"></i></div></div>
    </div>
    <ol class="ob-steps">${steps.map((x, i) => `
      <li class="${x.done ? 'done' : i === now ? 'now' : ''}">
        <h3><span class="ob-n">${x.done ? '✓' : i + 1}</span>${x.title}${x.optional ? ' <span class="ob-opt">Optional</span>' : ''}${x.logo ? `<img class="ob-logo" src="icons/logo-${x.logo}.${x.logo === 'claude' ? 'svg' : 'png'}" alt="">` : ''}</h3>
        <p>${x.text}</p>
        ${x.done ? `<span class="ok">${x.optional && x.skipped ? 'Skipped. Add it any time in Settings.' : 'Done'}</span>`
                 : `<div class="ob-acts"><button class="btn small${i === now ? ' primary pulse' : ''}" type="button" data-open="${x.open}">${x.btn}</button>${x.skip ? '<button class="ob-skip" type="button" data-ob="skip">Skip for now</button>' : ''}${x.manual ? '<button class="ob-skip" type="button" data-ob="manual">No CRM? Do it manually</button>' : ''}</div>`}
      </li>`).join('')}
    </ol>`;
  el.querySelectorAll('[data-who]').forEach(b => b.onclick = async () => { S.hunting = b.dataset.who; await saveS(); render(); });
  const man = el.querySelector('[data-ob="manual"]');
  if (man) man.onclick = () => setSource('manual');
  const skip = el.querySelector('[data-ob="skip"]');
  if (skip) skip.onclick = async () => { S.slackSkipped = true; await saveS(); renderOnboard(); };
  if (all) el.querySelector('[data-ob="hide"]').onclick = async () => {
    S.welcomeHidden = true; await saveS(); renderOnboard(); renderBanners();
    say('Happy hunting, Captain!');
  };
}

function renderBanners() {
  const b = [];
  if (new URLSearchParams(location.search).has('cover')) { document.body.classList.add('cover'); $('banners').innerHTML = ''; return; } // README pictures: board only
  if (!IS_EXT && !new URLSearchParams(location.search).has('clean')) b.push(`<div class="banner demo">👋 This is the online demo, with made-up companies. Install the Chrome extension to connect your own HubSpot and Slack. <a class="btn small" href="${REPO}#install-it-no-coding-needed-about-5-minutes" target="_blank" rel="noopener">How to install</a></div>`);
  else if (sandbox) b.push('<div class="banner demo">🏖️ <span><b>You\'re in the sandbox.</b> These whales are made up, so try anything. Your own whales are safe, and your Slack messages still use the real ones.</span> <button class="btn small primary" type="button" data-act="sandbox">Back to my whales</button></div>');
  else if (mode === 'demo' && $('onboard').hidden) b.push(`<div class="banner demo">Demo mode: these are made-up companies, and no real whales were harmed. Connect HubSpot in Settings to see your own. <button class="btn small primary pulse" type="button" data-open="hubspot">Connect HubSpot</button></div>`);
  const nChg = Object.keys(watch.changes || {}).length;
  if (nChg) b.push(`<div class="banner chgb">🔔 <span><b>${nChg} whale${nChg > 1 ? 's' : ''} changed</b> since you last looked. Hover a tagged tile to see what changed.</span> <button class="btn small" type="button" data-act="seen-all">Mark all seen</button></div>`);
  if (errorMsg) b.push(`<div class="banner err">⚠️ ${esc(errorMsg)} <button class="btn small" type="button" data-open="settings">Settings</button></div>`);
  warnings.forEach(w => b.push(`<div class="banner warn">⚠️ ${esc(w)}</div>`));
  if (notifyState.lastError && !(notifyState.lastSent > notifyState.lastErrorAt)) b.push(`<div class="banner err">📭 The last scheduled Slack notification didn't go out: ${esc(notifyState.lastError)}</div>`);
  $('banners').innerHTML = b.join('');
}

function renderStats() {
  const N = accounts.length, c = s => accounts.filter(a => a.s === s).length;
  const W = c('won'), Y = c('amber'), R = c('red'), L = c('lost'), G = c('grey');
  const hot = accounts.filter(a => heat(a, S) === 'hot').length, cold = accounts.filter(a => heat(a, S) === 'cold').length;
  const pipe = accounts.filter(a => a.s === 'amber' && a.deal).reduce((s, a) => s + (a.deal.amount || 0), 0);
  const wonAmt = accounts.filter(a => a.s === 'won' && a.won).reduce((s, a) => s + (a.won.amount || 0), 0);
  const pct = x => N ? Math.round(x / N * 100) : 0;
  const w = x => (N ? x / N * 100 : 0) + '%';
  // each colour on the bar gets its own whale-y hover tip (see the segtip listeners)
  const whales = n => n + (n === 1 ? ' whale' : ' whales');
  const seg = (n, col, line, plain) => n ? `<i style="width:${w(n)};background:${col}" data-tip="${esc(line)}" data-plain="${esc(plain)}"></i>` : '';
  $('stats').innerHTML = `
    <button class="stat go cap" type="button" data-over="all"><span class="k"><img class="kicon" src="icons/icon32.png" alt="">Whales to hunt</span><span class="v">${N}</span>
      <span class="bar" role="img" aria-label="${W} won, ${Y} being contacted, ${R} not contacted, ${L} lost, ${G} not linked">${seg(W, 'var(--won)', `🎯 ${whales(W)} harpooned`, 'Won')}${seg(Y, 'var(--amber-bar)', `🔭 ${whales(Y)} being hunted`, 'Being contacted')}${seg(R, 'var(--red)', `👀 ${whales(R)} not spotted yet`, 'Nobody has contacted them')}${seg(L, 'var(--lost)', `🌊 ${whales(L)} got away`, 'Lost')}${seg(G, 'var(--grey)', `🗺️ ${whales(G)} off the map`, 'Not linked to HubSpot yet')}</span></button>
    <button class="stat go" type="button" data-over="won"><span class="k"><span class="dot" style="background:var(--won)"></span>Won</span><span class="v">${W} <small>${pct(W)}%</small></span></button>
    <button class="stat go" type="button" data-over="amber"><span class="k"><span class="dot" style="background:var(--amber)"></span>Being contacted</span><span class="v">${Y} <small>${pct(Y)}%</small></span><span class="hint"><span class="nw">🔥 ${hot} hot</span> <span class="nw">🥶 ${cold} getting cold</span></span></button>
    <button class="stat go" type="button" data-over="red"><span class="k"><span class="dot" style="background:var(--red)"></span>Not contacted</span><span class="v">${R} <small>${pct(R)}%</small></span></button>
    <button class="stat go" type="button" data-over="lost"><span class="k"><span class="dot" style="background:var(--lost)"></span>Lost</span><span class="v">${L} <small>${pct(L)}%</small></span></button>
    <button class="stat go" type="button" data-over="pipe"><span class="k">Open pipeline</span><span class="v">${money(pipe, S.currency) || S.currency + '0'}</span></button>
    <button class="stat go" type="button" data-over="rev"><span class="k">Won revenue</span><span class="v">${money(wonAmt, S.currency) || S.currency + '0'}</span></button>`;
}

const dealStage = a => a.s === 'won' ? 'Closed won' : a.s === 'lost' ? 'Closed lost' : a.s === 'grey' ? '' : (a.deal ? a.deal.stage : 'No deal yet');
const touches = a => a.t == null ? '' : `✉️ ${a.e}  📞 ${a.c}  🤝 ${a.m}${a.mk ? `  📣 ${a.mk}` : ''}`;
// only when it adds something: someone other than the owner has been doing the emails, calls and meetings
// the faces above already name up to three people
const teamLine = a => a.team && a.team.length > 3 ? `<dt>On the hunt</dt><dd>${esc(nameList(a.team))}</dd>` : '';
const mkLine = a => a.mk ? `<dt>Marketing</dt><dd>📣 ${a.mk}, last ${ago(a.mkLast)}</dd>` : '';
const monthYear = ts => ts ? new Date(ts).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '';
const fullDate = ts => ts ? new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';

function visible() {
  return accounts
    .filter(a => (filter === 'all' || a.s === filter || heat(a, S) === filter) && a.name.toLowerCase().includes(query))
    .sort((x, y) => (S.sort === 'az' ? x.name.localeCompare(y.name) : x.rank - y.rank));
}

// The people on a whale, by name, busiest first: two names, then "+1". Everyone is on the hover card.
// Who someone is in the crew. It's all automatic: Harpoon reads their job title and dresses them to match.
// The title is the one typed in Settings, or else HubSpot's. No title: they're shown by their initials.
const added = () => mode === 'demo' ? [] : S.mates || []; // people you added by hand in Settings
const crewPeople = () => [...new Set(accounts.flatMap(a => [a.owner, ...(a.team || []), ...(a.closed || []).map(d => d.owner)]).concat(added()).filter(Boolean))].sort();
const hubTitle = o => (mode === 'demo' ? DEMO_TITLES : mode === 'live' ? titles : {})[o] || '';
const titleOf = o => (S.titles || {})[o] || hubTitle(o);
const rankNow = o => { const t = titleOf(o); return t ? rankFromTitle(t) || 'crew' : ''; };
let dealt = null; // everyone's faces, worked out once per draw
function crewOf(o) {
  const picked = ((S.crew || {})[o] || [])[1], rank = rankNow(o);
  dealt ||= dealFaces(crewPeople().map(name => ({ name, rank: rankNow(name) })));
  const face = !rank ? null : typeof picked === 'number' ? picked : (mode === 'demo' ? DEMO_FACES[o] : null) ?? dealt[o] ?? 0;
  return { rank, face };
}
const picture = (o, rank, face) => face == null ? initials(o) : portrait(rank, face);
const pic = o => { const c = crewOf(o); return `<i class="pic">${picture(o, c.rank, c.face)}</i>`; };
const crewCard = a => !huntersOf(a).length ? '' : '<div class="hands">' + huntersOf(a).slice(0, 3).map(o => `<div class="hand">${pic(o)}<b>${esc(o)}</b></div>`).join('') + '</div>';
const faces = list => `<span class="ppl${list.length > 1 ? ' two' : ''}" title="${esc(list.join(', '))}">${list.slice(0, 2).map(o => `<b class="who" data-who="${esc(o)}">${pic(o)}<span>${esc(o)}</span></b>`).join('')}${list.length > 2 ? `<b class="who">+${list.length - 2}</b>` : ''}</span>`;
// On a tile, each count gets its own bit of room.
const tileTouches = a => a.t == null ? '' : [['✉️', a.e], ['📞', a.c], ['🤝', a.m], ...(a.mk ? [['📣', a.mk]] : [])].map(([i, n]) => `<span class="tc"><i>${i}</i>${n}</span>`).join('');

// why a deal was won or lost, for the tile and the hover card
const whyOf = d => d ? reasonFor(d, reasonsNow()) : null;
const whyBox = (d, won) => { const w = whyOf(d); return w ? `<div class="why w-${won ? 'won' : 'lost'}"><small>${won ? 'Why we won it' : 'Why it got away'}</small>${esc(reasonText(w))}${notesHTML({ notes: notesFor(d, notesNow()) })}</div>` : won ? '' : '<div class="why w-lost">No reason added yet</div>'; };
const wonDeal = a => (a.closed || []).find(d => d.won);

function tileInner(a) {
  const h = heat(a, S), ds = dealStage(a);
  const stg = ds ? `<span class="stg">${a.s === 'won' ? '🏆 ' : ''}${esc(ds)}${a.s === 'won' && a.won && a.won.amount ? ' · ' + money(a.won.amount, S.currency) : ''}${a.s === 'lost' && a.lost.amount ? ' · ' + money(a.lost.amount, S.currency) : ''}</span>` : '';
  const right = a.s === 'grey' ? '<span>Link it</span>' : (huntersOf(a).length ? faces(huntersOf(a)) : '');
  let sub;
  if (a.s === 'amber' && a.manual) sub = `<span>${a.deal && a.deal.amount ? money(a.deal.amount, S.currency) : 'No deal value yet'}</span>`;
  else if (a.s === 'amber') sub = `<span class="em">${tileTouches(a)}${a.last != null ? `<span class="tc">${a.last}d</span>` : ''}</span>`;
  else if (a.s === 'won') sub = `<span>${a.won && a.won.date ? 'Won ' + monthYear(a.won.date) : 'Customer'}</span>`;
  else if (a.s === 'lost') { const w = whyOf(a.lost); sub = `<span>${w ? `💬 ${esc(w.group)}` : 'No reason yet'}</span>`; }
  else if (a.s === 'red') sub = `<span>${a.why === 'noowner' ? '😱 No owner' : a.manual ? '😳 Not contacted yet' : '😳 Never contacted'}</span>`;
  else sub = `<span>${a.missing ? 'Gone from HubSpot' : 'Not in HubSpot yet'}</span>`;
  return `<span class="top"><span class="name"><span class="rk" title="Priority #${a.rank}">${a.rank}</span>${esc(a.name)}${logoImg(a)}</span>${h ? `<span class="heat" title="${h === 'hot' ? 'Hot' : 'Getting cold'}">${HEAT[h]}</span>` : ''}</span>
    <span class="sr">${LABEL[a.s]}</span>${stg}<span class="row">${sub}${right}</span>`;
}

function tileHTML(a, tier = '') {
  const inner = tileInner(a);
  const h = heat(a, S), cls = `tile s-${a.s}${h ? ' heat-' + h : ''}`; // hot and cold whales get a warm or icy outline
  let el;
  if (a.manual) el = `<button type="button" class="${cls}" data-act="edit">${inner}</button>`; // manual: click to update it
  else if (a.s === 'grey') el = `<button type="button" class="${cls}" data-act="link">${inner}</button>`;
  else if (a.url) el = `<a class="${cls}" href="${esc(a.url)}" target="_blank" rel="noopener">${inner}</a>`;
  else el = `<button type="button" class="${cls}" data-act="open">${inner}</button>`;
  return `<div class="tw${tier ? ' ' + tier : ''}" data-key="${esc(a.key)}" draggable="true">${el}${tier.includes('top1') ? '<span class="topbadge" title="Your #1: the one you most want to land">🐋 Moby Dick</span>' : ''}${watch.changes && watch.changes[a.key] ? `<span class="chg k-${changeKind(watch.changes[a.key])}" title="${esc(describeChange(watch.changes[a.key], a, S.currency))}" aria-label="Changed: ${esc(describeChange(watch.changes[a.key], a, S.currency))}">${esc(changeTag(watch.changes[a.key]))}</span>` : ''}<i class="cb k1"></i><i class="cb k2"></i><i class="cb k3"></i><i class="cb k4"></i><button class="x" type="button" data-act="remove" title="Throw it back (remove)" aria-label="Remove ${esc(a.name)}">×</button></div>`;
}

// The company's logo: the one you picked, or else HubSpot's (tidied up by lib/logos.js), or else its first letter.
let logos = { own: {}, seen: {} }; // own: whale key -> picture or 'letter'. seen: HubSpot's picture link -> tidied picture
function logoImg(a, own = mode === 'demo' ? null : logos.own[a.key], fixed = mode === 'demo') {
  const got = own === 'letter' ? null : own || (mode === 'demo' ? a.logo && { d: a.logo, r: 1 } : a.logo && logos.seen[a.logo]);
  const tip = fixed ? '' : ` data-logo="${esc(a.key)}" title="Change the logo"`;
  if (got && got.d) return `<span class="co-logo"${tip} style="--r:${+got.r || 1}"><img src="${esc(got.d)}" alt="" draggable="false"></span>`;
  return `<span class="co-logo co-letter"${tip} aria-hidden="true" data-l="${esc(((mode === 'demo' ? a.name.replace(/^Whale /, '') : a.name).match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase())}"></span>`;
}
const redrawLogo = a => document.querySelectorAll(`.co-logo[data-logo="${CSS.escape(a.key)}"]`).forEach(el => { el.outerHTML = logoImg(a); });
const saveLogos = () => store.set({ logos });
// Read any of HubSpot's logos we haven't looked at yet, a few at a time. Each is read once, then again after a month in case it changed.
let readingLogos = false;
async function readLogos() {
  if (mode !== 'live' || readingLogos) return;
  readingLogos = true;
  try {
    const month = Date.now() - 30 * 86400000, wanted = [...new Set(accounts.map(a => a.logo).filter(Boolean))];
    const todo = wanted.filter(u => !logos.seen[u] || logos.seen[u].at < month);
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let u; (u = todo.shift());) {
        const got = await readLogo(u); if (!got) continue;
        logos.seen[u] = { ...got, at: Date.now() };
        accounts.filter(a => a.logo === u).forEach(redrawLogo);
      }
    }));
    if (mode !== 'live') return;
    Object.keys(logos.seen).forEach(u => { if (!wanted.includes(u)) delete logos.seen[u]; }); // whales thrown back
    await saveLogos();
  } finally { readingLogos = false; }
}
let logoKey = '', logoPick;
function openLogo(key) {
  const a = accounts.find(x => x.key === key); if (!a || mode === 'demo') return;
  logoKey = key; logoPick = logos.own[key]; $('pop').hidden = true;
  $('logoTitle').textContent = `Logo for ${a.name}`; $('logoErr').textContent = ''; $('logoFile').value = '';
  drawLogoPick(); $('logoDlg').showModal();
}
function drawLogoPick() {
  const a = accounts.find(x => x.key === logoKey), hub = !!(a.logo && logos.seen[a.logo] && logos.seen[a.logo].d);
  $('logoNow').innerHTML = logoImg(a, logoPick || null, true);
  $('logoHub').hidden = !hub || !logoPick; $('logoLetter').hidden = !(logoPick ? logoPick !== 'letter' : hub);
}
async function saveLogo() {
  const a = accounts.find(x => x.key === logoKey); if (!a) return;
  if (logoPick) logos.own[logoKey] = logoPick; else delete logos.own[logoKey];
  await saveLogos(); $('logoDlg').close(); redrawLogo(a);
}

function companyLink(a) {
  if (a.manual) return `<button class="co" type="button" data-act="edit" data-key="${esc(a.key)}">${esc(a.name)}</button>`;
  if (a.url) return `<a class="co" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name)}</a>`;
  return `<button class="co" type="button" data-act="${a.s === 'grey' ? 'link' : 'open'}" data-key="${esc(a.key)}">${esc(a.name)}</button>`;
}

function renderBoard() {
  const list = visible();
  const empty = accounts.length === 0;
  $('empty').hidden = !empty;
  if (empty) {
    $('empty').innerHTML = `${logoSVG(false, 'aria-hidden="true"')}<h3>Your boat is empty</h3><p class="lbl2">Add your whales, most important first, to start the hunt.</p><button class="btn primary" type="button" data-open="add">+ Add accounts</button>`;
  }
  const tiles = S.view !== 'list' || document.body.classList.contains('tv'); // TV mode always shows tiles
  $('grid').hidden = !tiles || empty;
  $('tablewrap').hidden = tiles || empty;
  if (tiles) { $('grid').innerHTML = tileRows(list); requestAnimationFrame(celebrateWins); requestAnimationFrame(pinClaude); }
  else {
    $('tablewrap').innerHTML = `<table class="list-t"><thead><tr><th>#</th><th>Status</th><th>Company</th><th></th><th>Owner</th><th>Lifecycle</th><th>Deal stage</th><th>Touches</th><th class="num">Last touch</th><th class="num">Value</th><th></th></tr></thead><tbody>${
      list.map(a => `<tr data-key="${esc(a.key)}"><td><input class="rkin" type="number" min="1" max="${accounts.length}" value="${a.rank}" aria-label="Priority of ${esc(a.name)}" title="Type a new number to re-rank"></td><td><span class="pill" style="background:var(--${a.s}-bg);color:var(--${a.s})"><span class="dot" style="background:currentColor"></span>${LABEL[a.s]}</span></td>
        <td><span class="co-cell">${companyLink(a)}${logoImg(a)}</span></td><td>${HEAT[heat(a, S)]}</td><td>${a.owner ? esc(a.owner) : (a.s === 'grey' ? '–' : '😱 No owner')}</td><td>${esc(a.life || '–')}</td><td>${esc(dealStage(a) || '–')}</td>
        <td>${a.s === 'amber' && a.t != null ? touches(a) : '–'}</td><td class="num">${a.last != null ? ago(a.last) : '–'}</td>
        <td class="num">${a.s === 'won' && a.won && a.won.amount ? money(a.won.amount, S.currency) : a.s === 'lost' && a.lost.amount ? money(a.lost.amount, S.currency) : a.deal && a.deal.amount ? money(a.deal.amount, S.currency) : '–'}</td>
        <td class="row-btns">${mode === 'demo' ? '' : `<button class="btn small ghost" type="button" data-logo="${esc(a.key)}">Logo</button>`}<button class="btn small ghost" type="button" data-act="remove">Throw back</button></td></tr>`).join('')}</tbody></table>`;
  }
  const G = accounts.filter(a => a.s === 'grey').length;
  $('count').textContent = empty ? '' : `Showing ${list.length} of ${accounts.length} whales · ${S.sort === 'az' ? 'sorted A–Z' : 'ranked by priority (drag a tile, or type a number in List view, to re-rank)'}${G ? ` · ${G} not linked to HubSpot yet` : ''}`;
}

// The size hierarchy: ranked by priority, #1 is the biggest tile, the top row is a touch bigger than the second,
// and the second a hair bigger than the rest. Sorted A–Z, filtered or searched, every tile is the same size.
function tileRows(list) {
  const ranked = S.sort !== 'az' && filter === 'all' && !query && list.length > 1;
  if (!ranked) return `<div class="grid">${list.map(a => tileHTML(a)).join('')}</div>`;
  const n = lastCols = tilesAcross();
  // Two to four whales sit in one row. Enough for two rows or fewer: share them out so both rows fill the screen (8 whales = 3 + 5), with no hole at the end.
  const oneRow = n > 2 && list.length <= Math.min(4, n);
  const twoRows = n > 2 && !oneRow && list.length < 2 * n;
  // Otherwise one fewer across the top, so every top tile is bigger. On a phone #1 gets the row.
  const topN = n <= 2 ? 1 : oneRow ? list.length : twoRows ? Math.floor((list.length - 1) / 2) : n - 1;
  const top = list.slice(0, topN), row2 = list.slice(topN, topN + n), rest = list.slice(topN + n);
  const cols = topN === 1 ? 'minmax(0, 1fr)' : `minmax(0, 1.35fr) repeat(${topN - 1}, minmax(0, 1fr))`;
  return `<div class="grid g-top" style="grid-template-columns:${cols}">${top.map((a, i) => tileHTML(a, i === 0 ? 't1 top1' : 't1')).join('')}</div>`
    + (row2.length + rest.length ? `<div class="grid"${twoRows ? ` style="grid-template-columns:repeat(${row2.length}, minmax(0, 1fr))"` : ''}>${row2.map(a => tileHTML(a, 't2')).join('')}${rest.map(a => tileHTML(a)).join('')}</div>` : '');
}
// how many tiles fit across at this screen size?
function tilesAcross() {
  const probe = document.createElement('div'); probe.className = 'grid';
  $('grid').append(probe);
  const n = getComputedStyle(probe).gridTemplateColumns.split(' ').filter(Boolean).length;
  probe.remove();
  return Math.max(1, n);
}
let lastCols = 0, resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => {
  if ($('grid').hidden || !$('grid').firstChild) return;
  if (tilesAcross() !== lastCols) renderBoard(); // more or fewer tiles fit across: rebuild the rows
}, 150); });

// five lines to start with, ten at most; the big screen has nobody to press the button, so it shows all ten
let logOpen = false;
function renderLog() {
  $('shiplog').hidden = mode === 'manual'; // the ship's log reads touches from HubSpot: nothing to show without a CRM
  if (mode === 'manual') return;
  const all = accounts.flatMap(a => (a.log || []).map(x => ({ ...x, a }))).filter(x => x.ts).sort((x, y) => y.ts - x.ts);
  const most = Math.min(all.length, 10), shown = logOpen || document.body.classList.contains('tv') ? most : Math.min(most, 5);
  const rows = all.slice(0, shown).map(x => `<tr><td>${companyLink(x.a)}</td><td>${logText(x)}</td><td>${esc(x.who || '–')}</td><td class="num">${ago(daysSince(x.ts))}</td></tr>`).join('');
  $('shiplog').innerHTML = `<h3>🧭 Ship's log <small>latest touches on your target accounts, pulled from HubSpot</small></h3>
    ${rows ? `<div class="tablewrap"><table class="log-t"><thead><tr><th>Company</th><th>Activity</th><th>Who</th><th class="num">When</th></tr></thead><tbody>${rows}</tbody></table></div>${most > 5 ? `<button class="linkbtn" id="logMore" type="button" aria-expanded="${logOpen}">${logOpen ? 'Show fewer' : `Show ${most - 5} more`}</button>` : ''}`
      : `<p class="lbl2">Nothing logged on your target accounts yet. Emails, calls, meetings and marketing activity show up here as soon as HubSpot has them.</p>`}
    <span class="small">Sales touches and marketing activity (forms, email clicks, ads, website visits), straight from HubSpot. Harpoon never changes anything.</span>`;
  if ($('logMore')) $('logMore').onclick = () => { logOpen = !logOpen; renderLog(); $('logMore').focus(); };
}

function renderStatus() {
  let t;
  if (mode === 'demo') t = sandbox ? '🏖️ Sandbox' : 'Demo data';
  else if (mode === 'manual') t = '✏️ Manual: click a whale to update it';
  else if (refreshing) t = 'Refreshing from HubSpot…';
  else t = lastUpdated ? `Updated ${agoMin(lastUpdated)}` : 'Not loaded yet';
  $('updated').innerHTML = `${esc(t)}${mode === 'live' && !refreshing ? ' <button class="btn small ghost" type="button" id="refreshBtn" aria-label="Refresh from HubSpot">↻ Refresh</button>' : ''}`;
  $('tvUpdated').textContent = mode === 'demo' ? 'Demo data' : mode === 'manual' ? '' : (lastUpdated ? 'Updated ' + agoMin(lastUpdated) : '');
}
function agoMin(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} hour${h > 1 ? 's' : ''} ago` : ago(Math.floor(h / 24));
}

// ---------- hover card ----------
// a thin progress strip for the deal stage (no labels: the stage name is in the row above)
function stageStrip(a) {
  const deal = dealStage(a);
  const stages = a.s === 'won' ? (a.won && a.won.stages) : (a.deal && a.deal.stages);
  const idx = stages ? stages.indexOf(deal) : -1;
  if (!stages || idx < 0 || stages.length > 8) return '';
  return `<div class="steps ${a.s === 'won' ? 'won' : ''}" style="grid-template-columns:repeat(${stages.length},1fr)" title="${esc(stages.join(' → '))}">${stages.map((s, i) => `<i class="${i <= idx ? 'on' : ''}"></i>`).join('')}</div>`;
}

// the hover card: kept short on purpose, the tile and the ship's log carry the rest
function card(a) {
  const h = heat(a, S);
  let out = `<h4><span>#${a.rank} ${esc(a.name)}</span><span>${HEAT[h]}</span></h4>`;
  const chg = watch.changes && watch.changes[a.key];
  if (chg) out += `<div class="chgline k-${changeKind(chg)}">${esc(describeChange(chg, a, S.currency))} <span>· ${agoMin(chg.at)}</span></div>`;
  out += crewCard(a);
  if (a.manual) {
    // manual mode: just what you've set, no touch data
    const sub = { won: `🏆 Won${a.won && a.won.date ? ' · ' + fullDate(a.won.date) : ''}`, amber: `Being contacted${h === 'hot' ? ' · talking a lot' : h === 'cold' ? ' · gone quiet' : ''}`, red: 'Not contacted', lost: `🌊 Got away${a.lost ? ' · ' + fullDate(a.lost.date) : ''}` }[a.s];
    out += `<div class="sub" style="color:var(--${a.s})">${sub}</div>`;
    if (a.s === 'won' || a.s === 'lost') out += whyBox(a.s === 'won' ? wonDeal(a) : a.lost, a.s === 'won');
    const amt = a.s === 'won' ? a.won && a.won.amount : a.s === 'lost' ? a.lost && a.lost.amount : a.deal && a.deal.amount;
    out += `<dl><dt>Owner</dt><dd>${esc(a.owner || (a.s === 'red' ? '😱 Nobody yet' : '–'))}</dd><dt>Deal value</dt><dd>${amt ? moneyFull(amt, S.currency) : '–'}</dd>${a.s === 'amber' ? `<dt>Stage</dt><dd>${esc((a.deal && a.deal.stage) || '–')}</dd>` : ''}</dl>`;
    if (a.s === 'amber') out += stageStrip(a);
    return out + '<div class="foot">Click to update it →</div>';
  }
  if (a.s === 'amber') {
    out += `<div class="sub" style="color:var(--amber)">Being contacted${a.t ? ` · ${a.t} touch${a.t === 1 ? "" : "es"}` : ''}</div>`;
    out += `<dl><dt>Owner</dt><dd>${esc(a.owner || '–')}</dd>${teamLine(a)}<dt>Last touch</dt><dd>${ago(a.last)}</dd>${mkLine(a)}<dt>Deal</dt><dd>${a.deal ? (a.deal.amount ? moneyFull(a.deal.amount, S.currency) : 'Open') : 'None yet'}</dd>${a.deal ? `<dt>Stage</dt><dd>${esc(a.deal.stage)}</dd>` : ''}</dl>`;
    out += stageStrip(a);
  } else if (a.s === 'won') {
    out += `<div class="sub" style="color:var(--won)">🏆 Won${a.won && a.won.date ? ' · ' + fullDate(a.won.date) : ''}</div>${whyBox(wonDeal(a), true)}`;
    out += `<dl><dt>Amount</dt><dd>${a.won && a.won.amount ? moneyFull(a.won.amount, S.currency) : '–'}</dd><dt>Owner</dt><dd>${esc(a.owner || '–')}</dd>${teamLine(a)}</dl>`;
  } else if (a.s === 'lost') {
    out += `<div class="sub" style="color:var(--lost)">🌊 Got away${a.lost.date ? ' · ' + fullDate(a.lost.date) : ''}</div>${whyBox(a.lost, false)}`;
    out += `<dl><dt>Amount</dt><dd>${a.lost.amount ? moneyFull(a.lost.amount, S.currency) : '–'}</dd><dt>Owner</dt><dd>${esc(a.lost.owner || a.owner || '–')}</dd>${teamLine(a)}<dt>Last touch</dt><dd>${ago(a.last)}</dd></dl>`;
  } else if (a.s === 'red') {
    out += `<div class="sub" style="color:var(--red)">Not contacted</div><div class="why" style="background:var(--red-bg)">${a.why === 'noowner'
      ? '😱 Nobody owns it yet. Give it an owner in HubSpot.'
      : `😳 ${esc(a.owner)} owns it, but nothing is logged yet.`}</div>${a.mk ? `<dl>${mkLine(a)}</dl>` : ''}`;
  } else {
    out += `<div class="sub" style="color:var(--grey)">Not linked to HubSpot</div>`;
  }
  out += `<div class="foot">${a.s === 'grey' ? 'Click to link it →' : a.url ? 'Click to open in HubSpot →' : 'Opens in HubSpot once connected'}</div>`;
  return out;
}

function showCard(tw) {
  const a = accounts.find(x => x.key === tw.dataset.key); if (!a) return;
  const pop = $('pop'), page = $('page');
  pop.innerHTML = card(a); pop.hidden = false;
  const pr = page.getBoundingClientRect(), tr = tw.getBoundingClientRect();
  let left = tr.right - pr.left + 8;
  if (left + 250 > pr.width) left = tr.left - pr.left - 248;
  if (left < 8) left = Math.max(8, tr.left - pr.left);
  const ph = pop.offsetHeight;
  let top = tr.top - pr.top;
  if (tr.top + ph > window.innerHeight - 10) top = tr.bottom - pr.top - ph; // would run off the bottom: grow upwards
  pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px';
}

// ---------- actions ----------
let toastTimer;
function say(msg, undo) {
  const t = $('toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" id="undoBtn">Undo</button>' : ''}`;
  t.hidden = false;
  if (undo) $('undoBtn').onclick = () => { undo(); t.hidden = true; };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 7000 : 4200);
}

// a small "are you sure?" window, so a whale can't be thrown back by a stray click
function askConfirm(title, text, ok) {
  return new Promise(resolve => {
    $('cfTitle').textContent = title; $('cfText').textContent = text; $('cfOk').textContent = ok;
    const d = $('confirmDlg');
    const done = v => { d.onclose = null; d.close(); resolve(v); };
    $('cfOk').onclick = () => done(true);
    $('cfNo').onclick = () => done(false);
    d.onclose = () => resolve(false);
    d.showModal(); $('cfNo').focus();
  });
}

async function removeAccount(key) {
  const a = accounts.find(x => x.key === key); if (!a) return;
  $('pop').hidden = true;
  if (!await askConfirm(`Throw back ${a.name}?`, `${a.name} comes off your target accounts and off the board.${mode === 'live' ? ' Nothing changes in HubSpot.' : ''}`, 'Throw it back')) return;
  if (mode === 'manual') {
    const before = manualList.slice();
    manualList = manualList.filter(r => r.key !== key);
    await saveManual(); render(); badge();
    say(`Threw back ${a.name}.`, async () => { manualList = before; await saveManual(); render(); badge(); });
  } else if (mode === 'demo') {
    const before = JSON.parse(JSON.stringify(demoState));
    if ((demoState.added || []).includes(key)) demoState.added = demoState.added.filter(k => k !== key);
    else demoState.removed = [...new Set([...(demoState.removed || []), key])];
    // a linked demo account is stored under its original key
    Object.entries(demoState.links || {}).forEach(([orig, k]) => { if (k === key) demoState.removed = [...new Set([...(demoState.removed || []), orig])]; });
    await saveDemo(); render(); badge();
    say(`Threw back ${a.name}.`, async () => { demoState = before; await saveDemo(); render(); badge(); });
  } else {
    const before = targets.slice(), beforeAcc = accounts.slice();
    targets = targets.filter(t => t.key !== key); accounts = accounts.filter(x => x.key !== key);
    await saveTargets(); render(); badge();
    say(`Threw back ${a.name}.`, async () => { targets = before; accounts = beforeAcc; await saveTargets(); render(); badge(); });
  }
}

function openDemoNote(key) {
  const a = accounts.find(x => x.key === key);
  say(`With HubSpot connected, this opens ${a ? a.name : 'the company'} in HubSpot, with every email, call and meeting on it. These are demo whales, so there's nothing to open yet.`);
}

// ---------- add accounts ----------
let rows = [], searching = false, pickNote = ''; // pickNote: the line above a long list, asking you to choose
const START = 20; // what we recommend to begin with (CAP is the most)
const normName = s => s.toLowerCase().replace(/\b(ltd|limited|inc|llc|plc|gmbh|group)\b\.?/g, '').replace(/[^\p{L}\p{N}]/gu, '') || s.trim().toLowerCase();
const isDomain = s => /\./.test(s) && !/\s/.test(s);
const onList = hit => accounts.some(a => (hit.id && a.id === hit.id) || a.key === hit.key);

async function find(raw) { return mode === 'live' ? hubspot.searchCompany(S.token, raw) : demoSearch(raw); }

async function runLines(lines) {
  if (searching) return;
  lines = [...new Set(lines.map(l => l.trim()).filter(Boolean))];
  const typed = lines.length; lines = lines.slice(0, CAP);
  pickNote = typed > CAP ? `<b>That's ${typed} companies.</b> Harpoon took the first ${CAP}, the most it holds. Untick any you don't want.` : '';
  if (mode === 'manual') { // no CRM to search: every line joins the board as Not contacted
    rows = lines.map(raw => ({ raw, hits: [], exact: false, choice: 'manual' }));
    $('findProgress').textContent = lines.length ? `${lines.length} checked.` : ''; drawResults(); return;
  }
  rows = []; searching = true; drawResults();
  $('findBtn').disabled = true;
  try {
    for (let i = 0; i < lines.length; i++) {
      $('findProgress').textContent = `Searching ${i + 1} of ${lines.length}…`;
      const raw = lines[i];
      let hits = [];
      try { hits = await find(raw); } catch (e) { $('findProgress').textContent = e.message; if (e.code === 'auth') break; }
      const exact = hits.length === 1 && (isDomain(raw) || normName(hits[0].name) === normName(raw));
      rows.push({ raw, hits, exact, choice: exact ? 0 : (hits.length ? '' : 'grey') });
      drawResults();
      if (mode === 'live') await new Promise(r => setTimeout(r, 260)); // HubSpot allows ~4 searches a second
    }
    $('findProgress').textContent = lines.length ? `Done: ${lines.length} checked.` : '';
  } finally { searching = false; $('findBtn').disabled = false; drawResults(); }
}

// the same company typed twice (say, its name and its website): only the first one counts
const rowId = r => r.choice === 'manual' || r.choice === 'grey' ? 'n:' + normName(r.raw) : r.hits[r.choice] ? r.hits[r.choice].key : null;
const typedTwice = r => { const id = rowId(r); return !!id && rows.slice(0, rows.indexOf(r)).some(q => rowId(q) === id); };

function rowState(r) {
  if (typedTwice(r)) return 'already';
  if (r.choice === 'manual' && accounts.some(a => normName(a.name) === normName(r.raw))) return 'already';
  if (r.exact && onList(r.hits[0])) return 'already';
  if (r.off) return 'skip'; // unticked
  if (r.choice === 'manual') return 'add';
  if (r.choice === 'skip' || r.choice === '') return 'skip';
  if (r.choice === 'grey') return accounts.some(a => a.unlinked && normName(a.name) === normName(r.raw)) ? 'already' : 'grey';
  const hit = r.hits[r.choice];
  return hit && onList(hit) ? 'already' : 'add';
}

function drawResults() {
  if (!rows.length) { $('results').innerHTML = ''; updateCount(); return; }
  const canTick = r => (r.choice === 'manual' || r.exact) && rowState(r) !== 'already';
  const tick = (r, i, name) => `<label class="pick"><input type="checkbox" data-t="${i}" ${r.off ? '' : 'checked'}><b>${esc(name)}</b></label>`;
  const bar = !searching && rows.filter(canTick).length > 1 ? '<div class="pickbar"><button class="linkbtn" type="button" data-all="1">Tick all</button><button class="linkbtn" type="button" data-all="">Untick all</button></div>' : '';
  $('results').innerHTML = `${pickNote ? `<p class="picknote">${pickNote}</p>` : ''}${bar}<div class="tablewrap"><table><thead><tr><th>You typed</th><th>${mode === 'manual' ? 'Company' : 'Match in HubSpot'}</th><th>What happens</th></tr></thead><tbody>${rows.map((r, i) => {
    const h = r.hits, have = typedTwice(r) ? 'Typed twice' : 'Already on board';
    if (r.choice === 'manual') return rowState(r) === 'already'
      ? `<tr><td>${esc(r.raw)}</td><td>${esc(r.raw)}</td><td><span class="tag" style="background:var(--grey-bg);color:var(--grey)">${have}</span></td></tr>`
      : `<tr><td>${esc(r.raw)}</td><td>${tick(r, i, r.raw)}</td><td><span class="tag" style="background:var(--won-bg);color:var(--won)">✅ Ready</span> Joins as Not contacted. Click it on the board to set the rest</td></tr>`;
    if (r.exact && rowState(r) === 'already') return `<tr><td>${esc(r.raw)}</td><td>${esc(h[0].name)}${h[0].domain ? ' · ' + esc(h[0].domain) : ''}</td><td><span class="tag" style="background:var(--grey-bg);color:var(--grey)">${have}</span></td></tr>`;
    if (r.exact) return `<tr><td>${esc(r.raw)}</td><td>${tick(r, i, h[0].name)}${h[0].domain ? ' · ' + esc(h[0].domain) : ''}</td><td><span class="tag" style="background:var(--won-bg);color:var(--won)">✅ Found</span> ${h[0].owner ? 'Owner ' + esc(h[0].owner) : 'No owner yet, so it starts red'}</td></tr>`;
    if (h.length) return `<tr><td>${esc(r.raw)}</td><td><select data-i="${i}" aria-label="Pick the right company for ${esc(r.raw)}"><option value="">Pick one…</option>${h.map((x, j) => `<option value="${j}" ${String(r.choice) === String(j) ? 'selected' : ''}>${esc(x.name)}${x.domain ? ' · ' + esc(x.domain) : ''}</option>`).join('')}<option value="grey" ${r.choice === 'grey' ? 'selected' : ''}>None of these: add as Not linked</option><option value="skip" ${r.choice === 'skip' ? 'selected' : ''}>Skip it</option></select></td><td><span class="tag" style="background:var(--amber-bg);color:var(--amber)">⚠️ ${h.length > 1 ? `${h.length} look alike` : 'Close match'}</span> Pick the right one</td></tr>`;
    return `<tr><td>${esc(r.raw)}</td><td><select data-i="${i}" aria-label="What to do with ${esc(r.raw)}"><option value="grey" ${r.choice === 'grey' ? 'selected' : ''}>Add it as Not linked</option><option value="skip" ${r.choice === 'skip' ? 'selected' : ''}>Skip it</option></select></td><td><span class="tag" style="background:var(--grey-bg);color:var(--grey)">❓ Lost at sea</span> Not in HubSpot. Link it later from the board</td></tr>`;
  }).join('')}</tbody></table></div>`;
  $('results').querySelectorAll('select').forEach(sel => sel.addEventListener('change', () => {
    const v = sel.value; rows[+sel.dataset.i].choice = (v === '' || v === 'grey' || v === 'skip') ? v : Number(v); updateCount();
  }));
  $('results').querySelectorAll('[data-t]').forEach(c => { c.onchange = () => { rows[+c.dataset.t].off = !c.checked; updateCount(); }; });
  $('results').querySelectorAll('[data-all]').forEach(b => { b.onclick = () => { rows.filter(canTick).forEach(r => { r.off = !b.dataset.all; }); drawResults(); }; });
  updateCount();
}

function updateCount() {
  const x = rows.filter(r => rowState(r) === 'add' || rowState(r) === 'grey').length;
  const total = accounts.length + x;
  const btn = $('confirmAdd');
  if (total > CAP) $('placeCount').innerHTML = `<span class="joke">🐋 "Easy, captain. This boat holds 100 whales. Throw one back before you hunt another."</span> (${total} of ${CAP}. Untick ${total - CAP} to carry on)`;
  else $('placeCount').innerHTML = `${accounts.length} whales + ${x} new = <b>${total}</b>${x && total > START ? `. About ${START} is easier to keep an eye on` : ''}`;
  btn.disabled = searching || !x || total > CAP;
  btn.textContent = x ? `Add ${x} to Harpoon` : 'Add to Harpoon';
}

async function confirmAdd() {
  const picks = rows.map(r => ({ r, st: rowState(r) })).filter(p => p.st === 'add' || p.st === 'grey');
  if (accounts.length + picks.length > CAP) return;
  if (mode === 'manual') {
    picks.forEach(({ r }) => manualList.push({ key: newManualKey(), name: r.raw.trim(), s: 'red' }));
    await saveManual();
  } else if (mode === 'demo') {
    demoState.added = demoState.added || [];
    picks.forEach(({ r, st }) => demoState.added.push(st === 'grey' ? 'u:' + r.raw : r.hits[r.choice].key));
    await saveDemo();
  } else {
    picks.forEach(({ r, st }) => {
      if (st === 'grey') targets.push({ key: 'u:' + r.raw, id: null, name: r.raw });
      else { const h = r.hits[r.choice]; targets.push({ key: 'hs:' + h.id, id: h.id, name: h.name }); }
    });
    await saveTargets();
  }
  $('addDlg').close();
  rows = []; pickNote = ''; drawResults(); $('addText').value = ''; $('findProgress').textContent = '';
  say(`Added ${picks.length}. Welcome aboard!`);
  if (mode === 'live') refresh(); else { render(); badge(); }
}

function parseCSV(text) {
  const lines = String(text).split(/\r?\n/).filter(l => l.trim());
  const cells = l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(c => c.trim()); };
  const head = cells(lines[0] || '').map(c => c.toLowerCase());
  const di = head.findIndex(c => c.includes('domain') || c.includes('website'));
  const ci = head.findIndex(c => c.includes('company') || c === 'name');
  const hasHead = di >= 0 || ci >= 0;
  return (hasHead ? lines.slice(1) : lines).map(l => { const c = cells(l); return (di >= 0 && c[di]) ? c[di] : c[ci >= 0 ? ci : 0]; }).filter(Boolean);
}

function showPane(p) {
  document.querySelectorAll('#addTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.pane === p));
  document.querySelectorAll('#addDlg .pane').forEach(el => { el.hidden = el.dataset.pane !== p; });
}

// ---------- link one account ----------
let linkKey = null, linkHits = [];
function openLink(key) {
  const a = accounts.find(x => x.key === key); if (!a) return;
  linkKey = key; linkHits = [];
  $('linkIntro').textContent = `Find the HubSpot company record for "${a.name}". Try the company's website for the most exact match.`;
  $('linkQ').value = a.name; $('linkResults').innerHTML = '';
  $('linkDlg').showModal();
  linkSearch();
}
async function linkSearch() {
  const q = $('linkQ').value.trim(); if (!q) return;
  $('linkResults').innerHTML = '<p class="lbl2">Searching…</p>';
  try { linkHits = await find(q); } catch (e) { $('linkResults').innerHTML = `<p class="errline">${esc(e.message)}</p>`; return; }
  $('linkResults').innerHTML = linkHits.length
    ? `<div class="tablewrap"><table><tbody>${linkHits.map((h, i) => `<tr><td><b>${esc(h.name)}</b>${h.domain ? ' · ' + esc(h.domain) : ''}</td><td>${h.owner ? 'Owner ' + esc(h.owner) : 'No owner'}</td><td class="num">${onList(h) ? '<span class="tag" style="background:var(--grey-bg);color:var(--grey)">Already on board</span>' : `<button class="btn small primary" type="button" data-pick="${i}">Link this one</button>`}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="lbl2">❓ Lost at sea: nothing in HubSpot matches. Try the website, or a shorter name.</p>';
}
async function pickLink(i) {
  const h = linkHits[i], a = accounts.find(x => x.key === linkKey); if (!h || !a) return;
  if (mode === 'demo') {
    if (a.key.startsWith('u:') && (demoState.added || []).includes(a.key)) {
      demoState.added = demoState.added.map(k => k === a.key ? h.key : k);
    } else {
      demoState.links = { ...(demoState.links || {}), [a.key]: h.key };
    }
    await saveDemo(); render(); badge();
  } else {
    targets = targets.map(t => t.key === a.key ? { key: 'hs:' + h.id, id: h.id, name: h.name } : t);
    await saveTargets(); refresh();
  }
  $('linkDlg').close();
  say(`Linked ${a.name} to ${h.name}.`);
}

// ---------- share to Slack ----------
let msgKind = 'daily', winSize = 'any';
// demo and sandbox: one made-up win for each size of celebration
const DEMO_WINS = { any: { name: 'Whale J', deal: 'Annual contract', amount: 24000, owner: 'Tom B.', rank: 10 }, top: { name: 'Whale G', deal: 'Annual contract', amount: 32000, owner: 'Sam K.', team: ['Sam K.', 'Jess R.'], rank: 7 }, moby: { name: 'Whale A', deal: 'Annual contract', amount: 61000, owner: 'Priya N.', rank: 1 } };
const DEMO_LOSS = { name: 'Whale F', deal: 'Starter plan', amount: 18000, owner: 'Priya N.', rank: 6 };
const MSGS = {
  daily: { name: 'Daily hunt', about: "Hot whales, whales in pursuit and whales getting away, with who's on each. Quiet days are skipped." },
  status: { name: 'Crew status', about: "The bigger picture: your whole target list, what's won, what's being contacted and what isn't yet." },
  win: { name: 'Deal won', about: "A celebration for the whole crew: the whale, the deal, who landed it and why. The bigger the whale, the bigger the show." },
  lost: { name: 'Deal lost', about: "Which whale got away, what it was worth and why. If nobody has said why yet, it asks the deal's owner." }
};
const allClosed = () => closedDeals(accounts, reasonsNow(), notesNow());
const latest = won => allClosed().find(d => d.won === won && (d.name || d.amount));
// Deal won and Deal lost show an example until there's a real one.
const isExample = kind => mode !== 'demo' && ((kind === 'win' && !buildRundown(accounts, S, {}).lastWin) || (kind === 'lost' && !latest(false)));
function message(kind = msgKind) {
  const demo = mode === 'demo', r = buildRundown(accounts, S, { demo });
  if (kind === 'status') return statusToSlack(r, S);
  if (kind === 'lost') { const d = latest(false); return lossToSlack(d ? { name: d.a.name, deal: d.name, amount: d.amount, owner: d.owner, rank: d.rank, reason: reasonText(d.why) } : DEMO_LOSS, S, { demo }); }
  if (kind !== 'win') return dailyToSlack(r, S);
  if (demo || !r.lastWin) return winToSlack(DEMO_WINS[winSize], S, { demo });
  const a = r.lastWin, d = wonDeal(a); // the latest win on the board
  return winToSlack({ reason: reasonText(whyOf(d)), name: a.name, deal: a.won.name, amount: a.won.amount, team: a.team, owner: a.owner, rank: accounts.findIndex(x => x.key === a.key) + 1 }, S);
}
function drawMessage() {
  const example = isExample(msgKind), ready = IS_EXT && !!S.webhook;
  document.querySelectorAll('#msgTabs [data-msg]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.msg === msgKind)); b.parentElement.classList.toggle('on', b.dataset.msg === msgKind);
  });
  $('msgTitle').textContent = MSGS[msgKind].name; $('msgAbout').textContent = MSGS[msgKind].about;
  $('winSizes').hidden = msgKind !== 'win' || (mode !== 'demo' && !example);
  document.querySelectorAll('#winSizes button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === winSize)));
  const msg = message();
  $('quietNote').hidden = !msg.quiet; $('exampleNote').hidden = !example;
  $('sharePreview').innerHTML = slackToHTML(msg, Object.fromEntries(Object.entries(S.slackIds || {}).map(([n, id]) => [id, n])));
  // Only the crew status has text and a picture to take with you. Examples are never sent.
  $('sendErr').innerHTML = ''; $('msgFoot').hidden = example;
  $('copyRecap').hidden = $('snapBox').hidden = msgKind !== 'status';
  $('sendNow').disabled = !ready; $('sendNow').textContent = 'Send to Slack now';
  $('shareWhere').textContent = ready ? `Posts to ${S.slackTo && S.slackTo.channel ? S.slackTo.channel : 'the channel you connected'}.` : '';
  if (msgKind === 'status') drawSnap();
  drawSchedule();
}
function openShare() {
  $('shareNote').innerHTML = !IS_EXT ? '<p class="banner demo">This is the online demo, so nothing can be sent. Install the extension to post to your Slack.</p>'
    : !S.webhook ? '<p class="banner warn">Slack isn\'t connected yet. <button class="btn small" type="button" data-open="slack">Add to Slack</button></p>' : '';
  $('shareIntro').textContent = 'Switch on the messages you want in Slack. Click one to see it and set it up.';
  drawMessage();
  $('shareDlg').showModal();
}
function drawSnap() { drawSnapshot($('snapCanvas'), accounts, S, { hideNames: $('snapHide').checked, demo: mode === 'demo' }); }
// the time goes by this computer's clock: say which one, for teams spread around
const zone = () => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; return z.includes('/') ? `${z.split('/').pop().replace(/_/g, ' ')} time` : "by this computer's clock"; };
function drawSchedule() {
  const { daily, status, time } = S.schedule, statusOn = status !== 'off';
  $('dailyIn').checked = !!daily; $('statusOn').checked = statusOn; $('winsIn').checked = !!S.wins; $('lossIn').checked = !!S.losses;
  $('when-daily').textContent = daily ? `Weekdays at ${time}` : 'Off';
  $('when-status').textContent = statusOn ? `${{ weekly: 'Every Monday', fortnightly: 'Every other Monday', monthly: 'First Monday of the month' }[status]} at ${time}` : 'Off';
  $('when-win').textContent = S.wins ? 'Within minutes of a win' : 'Off';
  $('when-lost').textContent = S.losses ? 'Within minutes of a loss' : 'Off';
  // the open message's own settings: only the two that go out on a timetable have any
  $('whenRow').hidden = !(msgKind === 'daily' && daily) && !(msgKind === 'status' && statusOn);
  $('statusIn').hidden = msgKind !== 'status'; if (statusOn) $('statusIn').value = status;
  $('whenAt').textContent = msgKind === 'status' ? 'at' : 'every weekday at';
  $('shareTime').value = time;
  const due = nextDue(msgKind === 'status' ? { ...S.schedule, daily: false } : { ...S.schedule, status: 'off' });
  $('shareNext').textContent = !due ? '' : `Next one${!S.webhook ? ' (once Slack is connected)' : mode === 'demo' && !sandbox ? ' (once your own whales are aboard)' : ''}: ${new Date(due).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}, ${zone()}.${daily && statusOn ? ` The ${msgKind === 'status' ? 'daily hunt' : 'crew status'} goes out at the same time of day.` : ''}`;
}
async function sendNow() {
  const btn = $('sendNow'); btn.disabled = true; btn.textContent = 'Sending…';
  try {
    await sendSlack(S.webhook, message());
    $('shareDlg').close();
    say('Sent to Slack. All hands on deck!');
  } catch (e) {
    $('sendErr').innerHTML = `<p class="errline">${esc(e.message)}</p>`;
  } finally { btn.disabled = false; btn.textContent = 'Send to Slack now'; }
}

// ---------- manual mode: no CRM ----------
// The sandbox: a practice board in this tab only. The background checks and Slack messages never look at it.
async function setSandbox(on) {
  sessionStorage.removeItem('claudePreview'); // every practice run starts from the top
  sandbox = on; if (on) sessionStorage.setItem('sandbox', '1'); else sessionStorage.removeItem('sandbox');
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  filter = 'all'; query = $('q').value = '';
  document.querySelectorAll('.controls .f').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === 'all')));
  await load(); render(); window.scrollTo(0, 0);
  say(on ? 'Welcome to the sandbox, Captain. Nothing here touches your own whales.' : 'Back to your own whales.');
  if (!on) { badge(); refresh(); }
}
// Switch where the whales come from. Each side keeps its own list, so you can go back and forth.
async function setSource(src) {
  sandbox = false; sessionStorage.removeItem('sandbox');
  S.source = src; await saveS();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  await load(); render(); badge();
  if (src === 'manual') say(accounts.length ? 'Manual mode: click any whale to update it.' : 'Manual mode, Captain. Add your whales, then click one to set its status, owner and deal.');
  else say(mode === 'live' ? 'Back on HubSpot.' : 'HubSpot it is. Connect it in Settings to see your own whales.');
}

let editKey = null;
function openEdit(key) {
  const r = manualList.find(x => x.key === key); if (!r) return;
  editKey = key;
  $('editTitle').textContent = r.name;
  $('edName').value = r.name;
  const st = r.s === 'amber' && (r.heat === 'hot' || r.heat === 'cold') ? r.heat : (r.s || 'red');
  document.querySelectorAll('input[name="edS"]').forEach(i => { i.checked = i.value === st; });
  $('edOwner').value = r.owner || '';
  $('ownerList').innerHTML = [...new Set(manualList.map(x => x.owner).concat(added()).filter(Boolean))].sort().map(o => `<option value="${esc(o)}">`).join('');
  $('edCur').textContent = S.currency;
  $('edAmt').value = r.amount || '';
  const stages = S.stages && S.stages.length ? S.stages : HUBSPOT_STAGES;
  $('edStage').innerHTML = `<option value="">No stage yet</option>` + stages.map(x => `<option ${x === r.stage ? 'selected' : ''}>${esc(x)}</option>`).join('')
    + (r.stage && !stages.includes(r.stage) ? `<option selected>${esc(r.stage)}</option>` : '');
  drawEditStatus();
  $('editDlg').showModal();
}
function drawEditStatus() {
  const v = (document.querySelector('input[name="edS"]:checked') || {}).value || 'red';
  const s = v === 'hot' || v === 'cold' ? 'amber' : v; // hot and getting cold are both "being contacted"
  $('edStageWrap').hidden = s !== 'amber';           // a deal stage only matters while you're working it
  $('edAmtLbl').textContent = s === 'won' ? 'Won value' : s === 'lost' ? 'Lost value' : 'Deal value';
  $('edAmtWrap').hidden = s === 'red';
}
async function saveEdit() {
  const r = manualList.find(x => x.key === editKey); if (!r) return;
  const before = r.s, was = manualDeal(r); // the deal it was closed on, if it was
  r.name = $('edName').value.trim() || r.name;
  const v = (document.querySelector('input[name="edS"]:checked') || {}).value || 'red';
  r.s = v === 'hot' || v === 'cold' ? 'amber' : v;
  r.heat = v === 'hot' || v === 'cold' ? v : '';
  r.owner = $('edOwner').value.trim();
  const amt = parseFloat(String($('edAmt').value).replace(/[^0-9.]/g, ''));
  r.amount = r.s === 'red' ? null : (isNaN(amt) ? null : amt);
  r.stage = r.s === 'amber' ? $('edStage').value : '';
  // moving on from a closed deal keeps it in the wins and losses log (unless it was only just marked: that's a slip of the hand)
  if (was && r.s !== before && Date.now() - was.date > 86400000) r.past = [was, ...(r.past || [])].slice(0, 20);
  if (r.s === 'won' && before !== 'won') r.wonAt = Date.now();
  if (r.s !== 'won') delete r.wonAt;
  if (r.s === 'lost' && before !== 'lost') r.lostAt = Date.now();
  if (r.s !== 'lost') delete r.lostAt;
  await saveManual();
  $('editDlg').close();
  render(); badge();
  const won = r.s === 'won' && before !== 'won', lost = r.s === 'lost' && before !== 'lost';
  if (won || lost) setTimeout(() => openWhy(allClosed().filter(d => d.id === (manualDeal(r) || {}).id)), won ? 1600 : 300); // let the harpoon land first
  // moving a whale from being contacted to won is news. Straight from not contacted is you filling in the board.
  if (lost && before === 'amber' && IS_EXT && S.webhook && S.losses) {
    try { await sendSlack(S.webhook, lossToSlack({ name: r.name, amount: r.amount, owner: r.owner, rank: manualList.indexOf(r) + 1, ask: false }, S)); return say(`${r.name} got away. The crew's been told in Slack.`); }
    catch (e) { return say(`${r.name} got away. Slack didn't get the message: ${e.message}`); }
  }
  if (won && before === 'amber' && IS_EXT && S.webhook && S.wins) {
    try { await sendSlack(S.webhook, winToSlack({ ask: false, name: r.name, amount: r.amount, owner: r.owner, rank: manualList.indexOf(r) + 1 }, S)); return say(`🏆 ${r.name} harpooned! The crew's been told in Slack.`); }
    catch (e) { return say(`🏆 ${r.name} harpooned! Slack didn't get the message: ${e.message}`); }
  }
  say(won ? `🏆 ${r.name} harpooned! Deal won.` : lost ? `${r.name} got away.` : `Saved ${r.name}.`);
}

// the Add window: in manual mode there's no HubSpot to search, so it just checks the list
function prepAdd() {
  const picked = mode === 'manual' ? 'manual' : sandbox || S.token || !IS_EXT ? 'hubspot' : ''; // nothing picked yet: just ask
  document.querySelectorAll('input[name="src"]').forEach(i => { i.checked = i.value === picked; });
  $('addMain').hidden = !picked;
  const man = mode === 'manual';
  document.querySelector('#addDlg .src-pick').hidden = sandbox;
  document.querySelector('#addTabs [data-pane="hs"]').hidden = man;
  $('addIntro').textContent = man
    ? 'Paste names or upload a CSV. Each whale joins the board as Not contacted. Then click it to set its status, owner and deal.'
    : sandbox ? 'Practice run: try Whale I, Whale J and Whale K, or any name you like.'
    : 'Paste names, upload a CSV, or pull in the companies already ticked as target accounts in HubSpot. Harpoon finds each one in HubSpot and asks you to check anything it isn\'t sure about.';
  $('findBtn').textContent = man ? '✅ Check the list' : '🔎 Find them in HubSpot';
  $('addHint').textContent = man ? 'One company per line, most important first.' : 'One company per line. A company name or its website (like acme.com) both work. A website is the most exact match.';
}

// help and feedback: a message in a bottle (opens a GitHub issue, so you can follow the reply)
function feedbackLinks() {
  const ver = IS_EXT ? chrome.runtime.getManifest().version : 'online demo';
  const issue = (title, body) => `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  if (FEEDBACK_FORM) {
    document.querySelectorAll('[data-fb="idea"], [data-fb="bug"]').forEach(a => { a.href = FEEDBACK_FORM; });
    document.querySelectorAll('[data-fb="guide"]').forEach(a => { a.href = REPO + '#readme'; });
    if ($('fbNote')) $('fbNote').textContent = "It's a short Google Form, no account needed. Leave your email only if you'd like to hear back.";
    return;
  }
  document.querySelectorAll('[data-fb="idea"]').forEach(a => { a.href = issue('Idea: ', `What would make Harpoon better for you?\n\n\n---\nHarpoon ${ver} · ${mode === 'manual' ? 'manual mode' : mode === 'live' ? 'HubSpot' : 'demo'}`); });
  document.querySelectorAll('[data-fb="bug"]').forEach(a => { a.href = issue('Leak in the hull: ', `What happened?\n\n\nWhat did you expect to happen?\n\n\n---\nHarpoon ${ver} · ${mode === 'manual' ? 'manual mode' : mode === 'live' ? 'HubSpot' : 'demo'} · ${navigator.userAgent}`); });
  document.querySelectorAll('[data-fb="guide"]').forEach(a => { a.href = REPO + '#readme'; });
}

// ---------- wins and losses: why ----------
let wlTab = 'lost', whyQueue = [], whyTotal = 0, whyLater = false, whyAdd = false;
const dealLine = d => [d.amount ? moneyFull(d.amount, S.currency) : '', d.name, fullDate(d.date)].filter(x => x && x !== '–').map(esc).join(' · ');

function openWins(tab) { wlTab = tab || wlTab; drawWins(); if (!$('wlDlg').open) $('wlDlg').showModal(); }
function drawWins() {
  const all = allClosed(), won = all.filter(d => d.won), lost = all.filter(d => !d.won), list = wlTab === 'won' ? won : lost;
  const avg = l => { const v = l.filter(d => d.amount); return v.length ? money(Math.round(v.reduce((n, d) => n + d.amount, 0) / v.length), S.currency) : '–'; };
  $('wlTabs').innerHTML = [['lost', 'Lost', lost], ['won', 'Won', won]].map(([k, t, l]) => `<button type="button" data-tab="${k}" aria-pressed="${k === wlTab}">${t} · ${l.length}</button>`).join('');
  $('wlFigs').innerHTML = [['Win rate', all.length ? Math.round(won.length / all.length * 100) + '%' : '–', `${won.length} won, ${lost.length} lost`], ['Average deal won', avg(won), ''], ['Average deal lost', avg(lost), '']]
    .map(([k, v, h]) => `<div class="stat"><span class="k">${k}</span><span class="v">${v}</span>${h ? `<span class="hint">${h}</span>` : ''}</div>`).join('');
  const groups = tally(list), most = groups[0] ? groups[0].n : 1, blank = list.filter(d => !d.why).length;
  $('wlWhy').hidden = !groups.length;
  $('wlWhy').innerHTML = `<h3>${wlTab === 'won' ? 'Why we win' : 'Why they get away'}</h3>${groups.map(g => `<div class="wl-bar"><span>${esc(g.group)}</span><i class="w-${wlTab}" style="--w:${g.n / most * 100}%"></i><span class="num">${g.n} ${g.n === 1 ? 'deal' : 'deals'}${g.amount ? ` · ${money(g.amount, S.currency)}` : ''}</span></div>`).join('')}${blank ? `<span class="small">${blank} more ${blank === 1 ? 'has' : 'have'} no reason yet.</span>` : ''}`;
  const why = d => d.why ? `<b>${esc(d.why.group)}</b>${d.why.text ? `<span>${esc(d.why.text)}</span>` : ''}${notesHTML(d, true)}<span class="wl-by">${d.why.by ? `<i>${esc(d.why.by)}</i>` : ''}<button class="linkbtn" type="button" data-add="${esc(d.id)}">+ Add to this</button>${d.why.from === 'harpoon' ? `<button class="linkbtn" type="button" data-why="${esc(d.id)}">Change</button>` : ''}${d.url && (d.why.from === 'harpoon' || d.notes.length) ? `<button class="linkbtn" type="button" data-hs="${esc(d.id)}">Copy to HubSpot</button>` : ''}</span>`
    : `<button class="btn small" type="button" data-why="${esc(d.id)}">Add the reason</button>`;
  $('wlList').innerHTML = list.length ? `<div class="tablewrap"><table class="wl-t"><thead><tr><th>Whale</th><th>Why</th><th class="num">Value</th><th>Owner</th><th class="num">When</th></tr></thead><tbody>${list.map(d =>
    `<tr><td>${d.url ? `<a class="co" href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.a.name)}</a>` : `<b>${esc(d.a.name)}</b>`}${d.name ? `<span>${esc(d.name)}</span>` : ''}</td><td class="wl-why">${why(d)}</td><td class="num">${d.amount ? money(d.amount, S.currency) : '–'}</td><td>${esc(d.owner || '–')}</td><td class="num">${d.date ? monthYear(d.date) : '–'}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="lbl2">${wlTab === 'won' ? 'No deals won yet. All hands on deck!' : 'Nothing has got away. Long may it last.'}</p>`;
  $('wlNote').textContent = mode === 'manual' ? 'Deals you marked as won or lost on the board.'
    : "Closed deals on your whales, straight from HubSpot. Anything typed into Harpoon stays in this Chrome. Copy it to HubSpot and it shows on the whole crew's boards.";
}
async function copyWhy(id) {
  const d = allClosed().find(x => x.id === id); if (!d || !d.why) return;
  try { await navigator.clipboard.writeText(fullReason(d)); } catch { return say("Couldn't copy it here. Select the words and copy them instead."); }
  window.open(d.url, '_blank', 'noopener');
  say(`Copied. Paste it into Closed ${d.won ? 'Won' : 'Lost'} Reason on the deal.`);
}

// Asks for the reason, one deal at a time. On your own board it opens by itself for your deals from the last month that HubSpot has no reason for.
function askWhy() {
  if (mode !== 'live' || whyLater || refreshing || document.body.classList.contains('tv') || document.querySelector('dialog[open]')) return;
  const solo = S.hunting === 'solo', open = unanswered(allClosed());
  if (!solo && S.me === '-') return;
  const mine = solo || !S.me ? open : open.filter(d => d.owner === S.me);
  if (mine.length) openWhy(mine, !solo && !S.me);
}
function openWhy(list, who = false, add = false) {
  if (!list.length) return;
  whyAdd = add;
  whyQueue = list; whyTotal = list.length;
  $('whyWho').hidden = !who; $('whyForm').hidden = who;
  if (who) {
    $('whyTitle').textContent = 'Which one are you, Captain?';
    $('whyPeople').innerHTML = crewPeople().map(o => `<button type="button" class="chip" data-me="${esc(o)}">${pic(o)}${esc(o)}</button>`).join('') + '<button type="button" class="chip" data-me="-">None of these</button>';
  } else drawWhy();
  if (!$('whyDlg').open) $('whyDlg').showModal();
}
const myName = () => S.hunting === 'solo' ? '' : S.me && S.me !== '-' ? S.me : S.myName || '';
function drawWhy() {
  const d = whyQueue[0], kind = d.won ? 'won' : 'lost', had = d.why || {};
  $('whyWho').hidden = true; $('whyForm').hidden = false;
  $('whyTitle').textContent = d.won ? `${d.a.name} is aboard!` : `${d.a.name} got away`;
  $('whyDeal').innerHTML = dealLine(d) + (whyTotal > 1 ? ` <span class="small">(${whyTotal - whyQueue.length + 1} of ${whyTotal})</span>` : '');
  $('whyQ').textContent = d.won ? 'What won it?' : 'What happened?';
  $('whyPick').innerHTML = REASONS[kind].map(r => `<label class="w-${kind}"><input type="radio" name="whyR" value="${esc(r)}"${had.group === r ? ' checked' : ''}><span>${esc(r)}</span></label>`).join('');
  $('whyPickBox').hidden = whyAdd; $('whySoFar').hidden = !whyAdd;
  if (whyAdd) $('whySoFar').innerHTML = `<small>So far</small><b>${esc(reasonText(d.why))}</b>${notesHTML(d)}`;
  $('whyTextLbl').innerHTML = whyAdd ? 'What would you add?' : 'In your own words <span class="ed-hint">optional</span>';
  $('whyText').value = whyAdd ? '' : had.text || '';
  $('whyByBox').hidden = S.hunting === 'solo';
  $('whyBy').value = myName() || (mode === 'manual' && !whyAdd ? d.owner || '' : '');
  $('whyNames').innerHTML = crewPeople().map(o => `<option value="${esc(o)}">`).join('');
  $('whyLater').textContent = whyAdd ? 'Cancel' : 'Ask me later';
  $('whyNote').textContent = tellSlack(d.won) ? `Your crew will see it in ${S.slackTo && S.slackTo.channel ? S.slackTo.channel : 'Slack'}.` : '';
  whyReady();
}
// a reason needs a pick; adding to one needs some words, and a name so the crew knows who said it
function whyReady() {
  $('whySave').disabled = whyAdd ? !$('whyText').value.trim() || (S.hunting !== 'solo' && !$('whyBy').value.trim()) : !document.querySelector('input[name="whyR"]:checked');
}
const notesHTML = (d, edit) => (d.notes || []).map((n, i) => `<span class="wl-note">${n.by ? `<b>${esc(n.by)}</b> ` : ''}${esc(n.text)}${edit ? ` <button class="linkbtn" type="button" data-unnote="${esc(d.id)}" data-i="${i}" aria-label="Remove this note">Remove</button>` : ''}</span>`).join('');
const tellSlack = won => IS_EXT && mode !== 'demo' && !!S.webhook && (won ? S.wins : S.losses);
async function saveNotes(id, list) {
  if (mode === 'demo') { demoState.notes = { ...(demoState.notes || {}), [id]: list }; await saveDemo(); }
  else { notes = { ...((await store.get('notes')).notes || {}), [id]: list }; await store.set({ notes }); }
  render(); if ($('wlDlg').open) drawWins();
}
async function dropNote(id, i) {
  const all = notesNow()[id] || [], d = allClosed().find(x => x.id === id), n = d && d.notes[i]; if (!n) return;
  await saveNotes(id, all.filter(x => x !== n)); say('Note removed.', () => saveNotes(id, all));
}
async function saveWhy() {
  const d = whyQueue[0], group = (document.querySelector('input[name="whyR"]:checked') || {}).value, text = $('whyText').value.trim().slice(0, 300), adding = whyAdd;
  if (!d || $('whySave').disabled) return;
  const by = S.hunting === 'solo' ? '' : $('whyBy').value.trim().slice(0, 60);
  if (by && by !== S.me && by !== S.myName) { S.myName = by; await saveS(); }
  const one = { won: d.won, text, by, at: Date.now(), ...(adding ? {} : { group }) };
  whyQueue.shift();
  if (whyQueue.length) drawWhy(); else $('whyDlg').close();
  if (adding) await saveNotes(d.id, [...(notesNow()[d.id] || []), one]);
  else {
    if (mode === 'demo') { demoState.reasons = { ...(demoState.reasons || {}), [d.id]: one }; await saveDemo(); }
    else { reasons = { ...((await store.get('reasons')).reasons || {}), [d.id]: one }; await store.set({ reasons }); }
    render(); if ($('wlDlg').open) drawWins();
  }
  const done = adding ? 'Added' : 'Logged';
  if (!tellSlack(d.won)) return say(`${done}. You can find it under Won and Lost at the top of the board.`);
  try { await sendSlack(S.webhook, reasonToSlack({ name: d.a.name, won: d.won, reason: adding ? text : reasonText(one), by, more: adding }, S)); say(`${done}, and the crew can see it in Slack.`); }
  catch (e) { say(`${done}, but Slack didn't get it: ${e.message}`); }
}

// ---------- the tiles along the top: hover for the short list, click for the whole one ----------
const amountOf = a => (a.s === 'won' ? a.won && a.won.amount : a.s === 'lost' ? a.lost && a.lost.amount : a.deal && a.deal.amount) || 0;
const cash = n => n ? money(n, S.currency) : '–';
const bigFirst = l => [...l].sort((x, y) => amountOf(y) - amountOf(x));
const statusOf = a => { const h = heat(a, S); return h === 'hot' ? '🔥 Hot' : h === 'cold' ? '🥶 Getting cold' : LABEL[a.s]; };
const OVER = {
  all: { title: 'Whales to hunt', list: () => [...accounts].sort((x, y) => x.rank - y.rank), side: statusOf, tip: 'Ranked by priority',
    figs: l => [['Whales', l.length], ['Contacted', Math.round(l.filter(a => ['won', 'amber', 'lost'].includes(a.s)).length / (l.length || 1) * 100) + '%'], ['Won', Math.round(l.filter(a => a.s === 'won').length / (l.length || 1) * 100) + '%']],
    cols: [['Status', statusOf], ['Owner', a => a.owner || '–'], ['Value', a => cash(amountOf(a)), 1]] },
  won: { title: 'Won', list: () => bigFirst(accounts.filter(a => a.s === 'won')), side: a => cash(amountOf(a)), wins: 'won' },
  amber: { title: 'Being contacted', list: () => accounts.filter(a => a.s === 'amber').sort((x, y) => (x.last ?? 9999) - (y.last ?? 9999)), side: a => a.last == null ? statusOf(a) : ago(a.last),
    figs: l => [['Whales', l.length], ['🔥 Hot', l.filter(a => heat(a, S) === 'hot').length], ['🥶 Getting cold', l.filter(a => heat(a, S) === 'cold').length]],
    cols: [['Deal stage', dealStageOf], ['Owner', a => a.owner || '–'], ['Touches', a => a.t ?? '–', 1], ['Last touch', a => a.last == null ? '–' : ago(a.last), 1]] },
  red: { title: 'Not contacted', list: () => accounts.filter(a => a.s === 'red').sort((x, y) => x.rank - y.rank), side: a => a.owner || 'No owner',
    figs: l => [['Whales', l.length], ['With an owner', l.filter(a => a.owner).length], ['No owner', l.filter(a => !a.owner).length]],
    cols: [['Owner', a => a.owner || 'No owner'], ['Priority', a => '#' + a.rank, 1]] },
  lost: { title: 'Lost', list: () => bigFirst(accounts.filter(a => a.s === 'lost')), side: a => cash(amountOf(a)), wins: 'lost' },
  pipe: { title: 'Open pipeline', list: () => bigFirst(accounts.filter(a => a.s === 'amber' && a.deal && a.deal.amount)), side: a => `${a.deal.stage ? a.deal.stage + ' · ' : ''}${cash(amountOf(a))}`,
    figs: l => { const t = l.reduce((n, a) => n + amountOf(a), 0); return [['Open pipeline', cash(t)], ['Deals', l.length], ['Average deal', cash(Math.round(t / (l.length || 1)))]]; },
    cols: [['Deal stage', dealStageOf], ['Owner', a => a.owner || '–'], ['Last touch', a => a.last == null ? '–' : ago(a.last), 1], ['Value', a => cash(amountOf(a)), 1]] },
  rev: { title: 'Won revenue', list: () => bigFirst(accounts.filter(a => a.s === 'won' && a.won && a.won.amount)), side: a => cash(amountOf(a)), wins: 'won' }
};
function dealStageOf(a) { return dealStage(a) || '–'; }
const EMPTY = 'Nothing here yet.';
function showStat(tile) {
  const o = OVER[tile.dataset.over], tip = $('stip'); if (!o) return;
  const l = o.list(), more = l.length - 6;
  tip.innerHTML = `<h3>${o.title}</h3>${o.tip ? `<p>${o.tip}</p>` : ''}${l.length ? `<dl>${l.slice(0, 6).map(a => `<dt>${o.tip ? `<i>${a.rank}</i> ` : ''}${esc(a.name)}</dt><dd>${esc(o.side(a))}</dd>`).join('')}</dl>${more > 0 ? `<p>and ${more} more</p>` : ''}` : `<p>${EMPTY}</p>`}`;
  tip.hidden = false;
  const pr = $('page').getBoundingClientRect(), r = tile.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(r.left - pr.left, pr.width - tip.offsetWidth - 8)) + 'px'; tip.style.top = (r.bottom - pr.top + 6) + 'px';
}
function openOver(kind) {
  const o = OVER[kind]; $('stip').hidden = $('segtip').hidden = true;
  if (!o) return; if (o.wins) return openWins(o.wins);
  const l = o.list();
  $('ovTitle').textContent = o.title;
  $('ovFigs').innerHTML = o.figs(l).map(([k, v]) => `<div class="stat"><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('');
  $('ovList').innerHTML = l.length ? `<div class="tablewrap"><table class="wl-t ov-t"><thead><tr><th>Whale</th>${o.cols.map(([h, , n]) => `<th${n ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${l.map(a =>
    `<tr><td>${a.url ? `<a class="co" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name)}</a>` : `<b>${esc(a.name)}</b>`}</td>${o.cols.map(([, f, n]) => `<td${n ? ' class="num"' : ''}>${esc(f(a))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="lbl2">${EMPTY}</p>`;
  if (!$('ovDlg').open) $('ovDlg').showModal();
}

// ---------- settings ----------
const webNote = () => document.querySelectorAll('.js-webnote').forEach(el => { el.innerHTML = IS_EXT ? '' : '<p class="banner demo">This is the online demo. Connecting HubSpot and Slack only works in the Chrome extension.</p>'; });
function openSettings() {
  webNote();
  ['disconnect', 'addSlack', 'hookIn', 'testSlack'].forEach(id => { $(id).disabled = !IS_EXT; });
  $('hookIn').value = S.slackTo ? '' : S.webhook; drawSlack();
  drawHs();
  $('mentionsIn').checked = !!S.mentions;
  $('hotT').value = S.hotTouches; $('hotD').value = S.hotDays; $('coldD').value = S.coldDays;
  $('coIn').value = S.company || ''; $('curIn').value = S.currency; $('skinIn').value = S.skin; $('huntIn').value = S.hunting || 'team';
  $('demoSec').hidden = mode !== 'demo';
  $('sandSec').hidden = !IS_EXT || !(S.token || S.source === 'manual');
  $('sandBtn').textContent = sandbox ? 'Back to my whales' : 'Open the sandbox';
  $('sandNote').textContent = sandbox ? 'Your own whales are just as you left them.' : 'A practice board with 8 made-up whales. Your own whales stay just as they are.';
  $('clearSec').hidden = mode === 'demo' || !accounts.length; // the demo has its own reset
  $('hotSec').hidden = S.source === 'manual';
  $('manSec').hidden = S.source !== 'manual';
  $('stagesIn').value = (S.stages && S.stages.length ? S.stages : HUBSPOT_STAGES).join('\n');
  feedbackLinks();
  $('slackResult').innerHTML = '';
  drawCrew(); drawMe(); drawConns(true);
  ['lookSec', 'crewSec', 'moreSec', 'helpSec'].forEach(id => { $(id).open = false; });
  $('moreSec').hidden = ['sandSec', 'clearSec', 'demoSec'].every(id => $(id).hidden);
  $('settingsDlg').showModal();
}
function drawMe() {
  const people = [...new Set(accounts.flatMap(a => [a.owner, ...(a.team || [])]).concat(added()).concat(S.me && S.me !== '-' ? S.me : []).filter(Boolean))].sort();
  $('meRow').hidden = mode !== 'live' || S.hunting === 'solo' || !people.length;
  $('meIn').innerHTML = '<option value="">Ask me next time</option>' + people.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('') + "<option value=\"-\">None of them (don't ask me)</option>";
  $('meIn').value = S.me || '';
}
// Your crew: Harpoon has already ranked everyone. Here you can change a rank or choose a face.
let crewOpen = '';
function drawCrew() {
  dealt = null;
  const people = crewPeople(), el = $('crewList'), ids = !!S.webhook;
  $('tagRow').hidden = !ids || !people.length;
  el.classList.toggle('has-ids', ids);
  el.innerHTML = people.length ? `<div class="mate mate-h" aria-hidden="true"><span></span><span>Name</span><span>Job title</span>${ids ? `<span>${FIND_PEOPLE ? 'Slack' : 'Slack ID'}</span>` : ''}</div>` + people.map(o => {
    const c = crewOf(o), open = crewOpen === o && !!c.rank;
    return `<div class="mate" data-p="${esc(o)}">${c.rank ? `<button type="button" class="face" aria-expanded="${open}" aria-label="Change ${esc(o)}'s face">${picture(o, c.rank, c.face)}</button>` : `<span class="face still">${initials(o)}</span>`}<b>${esc(o)}</b>`
      + `<input class="field title" aria-label="${esc(o)}'s job title" placeholder="Job title" maxlength="80" value="${esc(titleOf(o))}">`
      + (!ids ? '' : FIND_PEOPLE && (S.slackIds || {})[o] ? `<span class="linked">✓ Matched <button type="button" class="linkbtn unlink" aria-label="Unlink ${esc(o)} from Slack">Undo</button></span>`
        : `<input class="field sid" aria-label="${esc(o)}'s ${FIND_PEOPLE ? 'work email' : 'Slack ID'}" placeholder="${FIND_PEOPLE ? 'Work email' : 'U012AB3CD'}" autocomplete="off" spellcheck="false" value="${esc((S.slackIds || {})[o] || (FIND_PEOPLE && (S.emails || {})[o]) || '')}">`)
      + (added().includes(o) ? `<span class="mate-do">${(S.emails || {})[o] ? `<button type="button" class="linkbtn mate-i" aria-label="Write ${esc(o)} an invite">Invite</button>` : ''}<button type="button" class="linkbtn mate-x" aria-label="Remove ${esc(o)} from your crew">Remove</button></span>` : '')
      + (open ? `<div class="pick" role="group" aria-label="Pick a face for ${esc(o)}">${[...Array(FACES).keys()].map(n => `<button type="button" class="face" data-n="${n}" aria-pressed="${c.face === n}" aria-label="Face ${n + 1}">${portrait(c.rank, n)}</button>`).join('')}</div>` : '') + '</div>';
  }).join('') : '';
  drawAddMate(people);
  el.querySelectorAll('.mate[data-p]').forEach(m => {
    const o = m.dataset.p, job = m.querySelector('.title'), sid = m.querySelector('.sid'), face = m.querySelector('button.face');
    job.onchange = async () => { // cleared, or the same as HubSpot's: follow HubSpot again
      const t = { ...(S.titles || {}) }, v = job.value.trim(); if (v && v !== hubTitle(o)) t[o] = v; else delete t[o];
      S.titles = t; await saveS(); drawCrew(); render();
    };
    if (sid) sid.onchange = async () => { // a Slack ID, or an email to find them by
      const v = sid.value.trim(), id = v.toUpperCase();
      if (EMAIL.test(v) && FIND_PEOPLE) { S.emails = { ...(S.emails || {}), [o]: v.toLowerCase() }; await saveS(); const hit = await findInSlack(v.toLowerCase()).catch(e => e); if (hit && hit.id) { S.slackIds = { ...(S.slackIds || {}), [o]: hit.id }; await saveS(); say(`${o} is matched in Slack.`); } else if (hit && hit.code === 'signin') matchCrew(true); else say(hit ? hit.message : `Slack doesn't know ${v}.`); return drawCrew(); }
      if (v && !SLACK_ID.test(id)) { sid.value = (S.slackIds || {})[o] || ''; return say(FIND_PEOPLE ? "That email doesn't look right." : "That doesn't look like a Slack ID. It starts with U, like U012AB3CD."); }
      S.slackIds = { ...(S.slackIds || {}), [o]: id }; await saveS(); if (FIND_PEOPLE) drawCrew();
    };
    const un = m.querySelector('.unlink'); if (un) un.onclick = async () => { S.slackIds = { ...S.slackIds, [o]: '' }; await saveS(); drawCrew(); };
    const inv = m.querySelector('.mate-i'); if (inv) inv.onclick = () => invite(o);
    const off = m.querySelector('.mate-x');
    if (off) off.onclick = async () => { // what you typed about them goes too, unless they're on a whale anyway
      S.mates = added().filter(x => x !== o);
      if (!crewPeople().includes(o)) ['titles', 'slackIds', 'crew', 'emails'].forEach(k => { const v = { ...(S[k] || {}) }; delete v[o]; S[k] = v; });
      await saveS(); drawCrew(); drawMe(); render(); say(`${o} is off the crew list.`);
    };
    if (face) face.onclick = () => { crewOpen = crewOpen === o ? '' : o; drawCrew(); };
    m.querySelectorAll('.pick .face').forEach(b => { b.onclick = async () => { S.crew = { ...(S.crew || {}), [o]: ['', +b.dataset.n] }; await saveS(); drawCrew(); render(); }; });
  });
}
// Add someone by hand: a manager without whales, or anyone at all if you don't use HubSpot
const SLACK_ID = /^[UW][A-Z0-9]{6,}$/, EMAIL = /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/;
function drawAddMate(people) {
  const demo = mode === 'demo', find = FIND_PEOPLE && !!S.webhook;
  $('mateAdd').hidden = demo; if (demo) $('mateForm').hidden = true;
  $('crewNote').textContent = demo ? "This is the made-up crew. Your own crew shows here once you've connected HubSpot or added your own whales."
    : mode === 'live' ? 'Anyone who owns or works on one of your whales in HubSpot joins by themselves. Add anyone else, like a manager.'
    : people.length ? 'Whale owners join by themselves. Add anyone else, like a manager.' : 'Add the people hunting with you.';
  $('mateMatch').hidden = demo || !find || !people.some(o => !(S.slackIds || {})[o]);
  $('matchNote').hidden = !find; $('sidNote').hidden = find;
}
const SITE = 'https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/';
const nameFrom = mail => mail.split('@')[0].split('+')[0].split(/[._-]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const mailOf = async () => ({ ...(mode === 'live' ? await hubspot.crewMail(S.token).catch(() => ({})) : {}), ...(S.emails || {}) });
async function addMate() {
  const mail = $('mateMail').value.trim().toLowerCase(), job = $('mateJob').value.trim(); let name = $('mateName').value.trim().replace(/\s+/g, ' ');
  const stop = (why, id) => { $('mateErr').textContent = why; $('mateSave').disabled = false; $(id).focus(); };
  $('mateErr').textContent = '';
  if (!mail && !name) return stop('Type their work email, or just their name.', 'mateMail');
  if (mail && !EMAIL.test(mail)) return stop("That email doesn't look right.", 'mateMail');
  $('mateSave').disabled = true;
  const known = mail && Object.entries(await mailOf()).find(([, m]) => m === mail); // already in your HubSpot
  let hit = null; if (mail && FIND_PEOPLE && S.webhook) hit = await findInSlack(mail).catch(() => null);
  name = (known && known[0]) || name || (hit && hit.name) || nameFrom(mail);
  const twin = crewPeople().find(o => o.toLowerCase() === name.toLowerCase());
  if (twin) return stop(`${twin} is already in your crew.`, mail ? 'mateMail' : 'mateName');
  S.mates = [...added(), name];
  if (mail) S.emails = { ...(S.emails || {}), [name]: mail };
  if (job || (hit && hit.title)) S.titles = { ...(S.titles || {}), [name]: job || hit.title.slice(0, 80) };
  if (hit) S.slackIds = { ...(S.slackIds || {}), [name]: hit.id };
  await saveS();
  ['mateMail', 'mateName', 'mateJob'].forEach(i => { $(i).value = ''; });
  $('mateSave').disabled = false; $('mateForm').hidden = true; $('mateAdd').setAttribute('aria-expanded', 'false');
  drawCrew(); drawMe(); render(); say(`${name} is aboard${hit ? ' and matched in Slack' : ''}!`);
  if (mail && $('mateInv').checked) invite(name);
}
// An invite, written for you in your own email app. Harpoon never sends email itself.
function invite(name) {
  const list = [...accounts].slice(0, 30).map(a => a.name);
  const body = `Ahoy ${name.split(' ')[0]},\n\nCome aboard Harpoon! It's a free Chrome extension that puts our most important companies (whales) on one board, so we can all see who's hot, who's going cold and who's won.\n\n1. Get Harpoon: ${SITE}\n2. Connect your HubSpot when it asks.\n3. Press Add accounts and paste in our whales${list.length ? `:\n\n${list.join('\n')}` : '.'}\n\nAll hands on deck!`;
  const a = document.createElement('a'); a.href = `mailto:${S.emails[name]}?subject=${encodeURIComponent('Come aboard Harpoon')}&body=${encodeURIComponent(body)}`;
  document.body.append(a); a.click(); a.remove();
}
// Finds everyone in Slack by their work email, so nobody copies IDs. By itself it only tries people it hasn't tried.
let matching = false;
async function matchCrew(asked) {
  if (!FIND_PEOPLE || !IS_EXT || !S.webhook || mode === 'demo' || matching) return;
  if (!(await store.get('slackPeople')).slackPeople) { if (asked) await startSlackSignIn({ people: true }).catch(e => say(e.message)); return; }
  matching = true; const mails = await mailOf(), ids = S.slackIds || {}, found = {}; let why = '';
  for (const o of crewPeople().filter(o => mails[o] && (asked ? !ids[o] : ids[o] === undefined))) {
    try { const hit = await findInSlack(mails[o]); found[o] = hit ? hit.id : ''; } catch (e) { why = e.message; break; }
  }
  matching = false; const n = Object.values(found).filter(Boolean).length;
  if (Object.keys(found).length) { S.slackIds = { ...(S.slackIds || {}), ...found }; await saveS(); drawCrew(); }
  const left = crewPeople().filter(o => !(S.slackIds || {})[o]).length;
  if (asked || n) say(why || `${n} ${n === 1 ? 'person' : 'people'} matched in Slack${left ? `. ${left} still to match: type their work email beside their name` : ''}.`);
}
async function setSchedule(change) {
  if (change && change.status === 'fortnightly' && S.schedule.status !== 'fortnightly') change = { ...change, since: fortnightFrom(S.schedule.time) };
  S.schedule = { ...S.schedule, ...change };
  await saveS();
  if (IS_EXT) { try { await chrome.runtime.sendMessage({ type: 'reschedule' }); } catch { /* ignore */ } }
  render(); if ($('shareDlg').open) drawSchedule();
}
// Connections: what still needs connecting is open, at the top. Once it's all connected, it folds away lower down.
function drawConns(place) {
  const to = S.slackTo && S.slackTo.channel, rows = [['connHs', !!S.token, 'Connected', S.source === 'manual'], ['connSlack', !!S.webhook, to ? `Connected to ${to}` : 'Connected', false]];
  rows.forEach(([id, on, t]) => { const st = $(id).querySelector('.cst'); st.textContent = on ? `✓ ${t}` : 'Not connected'; st.classList.toggle('on', on); });
  const todo = rows.filter(r => !r[1] && !r[3]);
  $('connSt').textContent = todo.length ? '' : `✓ ${rows.filter(r => r[1]).map(r => r[0] === 'connHs' ? 'HubSpot' : 'Slack').join(' and ')}`; $('connSt').classList.add('on');
  // Claude is a bonus, so it never counts as something still to do. The sandbox shows its own pretend one instead.
  const cl = $('connClaude'), st = cl.querySelector('.cst'); cl.hidden = !!claude; st.textContent = claudeLink ? '✓ Connected' : 'Not connected'; st.classList.toggle('on', !!claudeLink);
  $('clOff').hidden = !!claudeLink; $('clOnIn').hidden = !claudeLink; $('clTry').hidden = !IS_EXT || !(S.token || S.source === 'manual');
  $('clUsed').textContent = claudeLink && claudeLink.used ? `Claude last looked ${ago(daysSince(claudeLink.used))}.` : '';
  if (claudeLink && !todo.length) $('connSt').textContent = `✓ ${[...rows.filter(r => r[1]).map(r => r[0] === 'connHs' ? 'HubSpot' : 'Slack'), 'Claude'].join(', ').replace(/, ([^,]+)$/, ' and $1')}`;
  if (!place) { if (claude) claude.conns(); return; }
  rows.forEach(([id, on, , skip]) => { $(id).open = !on && !skip; });
  [...rows].sort((x, y) => x[1] - y[1]).forEach(([id]) => $('conns').append($(id)));
  $('conns').append(cl); cl.open = false;
  $('connSec').open = todo.length > 0;
  if (todo.length) $('manSec').before($('connSec')); else $('crewSec').before($('connSec'));
  if (claude) claude.conns(true);
}
function drawHs() {
  $('hsNot').hidden = !!S.token; $('hsOn').hidden = !S.token;
  $('hsSign').hidden = $('useKey').hidden = !canSignIn; $('hsKey').open = !canSignIn;
  $('hsKey').classList.toggle('only', !canSignIn); // no button yet: the key steps are the way in
  drawConns();
}
// Connect HubSpot, and nothing else: straight to HubSpot's own page, or a small window for the key.
let thenAdd = false; // came from "Add your target accounts": go back there once connected
function connectHubSpot(withKey) {
  if (canSignIn && IS_EXT && !withKey) return signInHubSpot();
  webNote(); drawHs(); if (withKey) $('hsKey').open = true;
  ['signHs', 'tokenIn', 'testHs'].forEach(id => { $(id).disabled = !IS_EXT; });
  $('tokenIn').value = ''; $('hsResult').innerHTML = '';
  document.querySelectorAll('#scopes .scope').forEach(b => b.classList.remove('done'));
  drawScopes();
  $('hsDlg').showModal();
  $('openKeys').focus();
}

// The key route, made as short as HubSpot allows. This link opens the blank "Create service key" form in whichever account you pick.
const KEY_PAGE = 'https://app.hubspot.com/l/service-keys/create';
function drawScopes() {
  const all = [...document.querySelectorAll('#scopes .scope')], next = all.find(b => !b.classList.contains('done'));
  all.forEach(b => {
    const done = b.classList.contains('done');
    b.classList.toggle('next', b === next);
    b.querySelector('.tick').textContent = done ? '✓' : '';
    b.querySelector('.do').textContent = done ? 'Copied' : 'Copy';
  });
  const n = all.filter(b => b.classList.contains('done')).length;
  $('scopeCount').textContent = `${n} of ${all.length} copied`;
}
async function copyScope(b) {
  try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { return say('Chrome blocked the copy. Select the text and copy it instead.'); }
  b.classList.add('done'); drawScopes();
}
// Two windows side by side, so there's no hopping between tabs. Harpoon goes back to its old size afterwards.
let oldSize = null;
async function openKeyPage() {
  const w = IS_EXT && chrome.windows ? await chrome.windows.getCurrent().catch(() => null) : null;
  const a = { x: screen.availLeft || 0, y: screen.availTop || 0, w: screen.availWidth, h: screen.availHeight };
  if (!w || w.state === 'fullscreen' || a.w < 1200) return void window.open(KEY_PAGE, '_blank', 'noopener');
  const left = Math.round(a.w * 0.46);
  try {
    if (!oldSize) oldSize = { id: w.id, state: w.state, left: w.left, top: w.top, width: w.width, height: w.height };
    if (w.state !== 'normal') await chrome.windows.update(w.id, { state: 'normal' });
    await chrome.windows.update(w.id, { left: a.x, top: a.y, width: left, height: a.h });
    const box = { left: a.x + left, top: a.y, width: a.w - left, height: a.h };
    const n = await chrome.windows.create({ url: KEY_PAGE, ...box, focused: true });
    if (n && n.width !== box.width) await chrome.windows.update(n.id, box).catch(() => {});
  } catch (e) { await putSizeBack(); chrome.tabs.create({ url: KEY_PAGE }); }
}
async function putSizeBack() {
  const o = oldSize; oldSize = null; if (!o) return;
  try { await chrome.windows.update(o.id, o.state === 'normal' ? { left: o.left, top: o.top, width: o.width, height: o.height } : { state: o.state }); } catch (e) { /* window moved on */ }
}
async function signInHubSpot() {
  if (!IS_EXT) return say('This is the online demo. Connect HubSpot works in the Chrome extension.');
  try { await startHubSpotSignIn(); } catch (e) { say(e.message); }
}
async function hubspotLinked(r) {
  if (!r.ok) return say(r.error);
  S = await store.loadSettings(); drawHs(); $('hsDlg').close();
  await load(); render(); landHo(); refresh();
}
function landHo() {
  const back = thenAdd; thenAdd = false;
  if (back) $('addBtn').click();
  say(back ? 'Land ho! HubSpot is connected.' : !S.webhook ? 'Land ho! HubSpot is connected. Next: Slack.' : !targets.length ? 'Land ho! HubSpot is connected. Now add your whales.' : 'Land ho! HubSpot is connected.');
}
async function testHs() {
  const token = $('tokenIn').value.trim();
  if (!token) { $('hsResult').innerHTML = '<p class="errline">Paste your HubSpot key first.</p>'; return; }
  $('hsResult').innerHTML = '<p class="lbl2">Testing the connection…</p>'; $('testHs').disabled = true;
  try {
    const r = await hubspot.testConnection(token);
    const list = r.checks.map(c => `<span>${c.ok ? '✅' : '❌'} ${esc(c.label)}${c.ok ? '' : c.code === 'scope' ? ': missing a permission (scope) on the key' : ': not reachable'}</span>`).join('');
    const companiesOk = r.checks[0] && r.checks[0].ok;
    $('hsResult').innerHTML = `<div class="${companiesOk ? 'okline' : 'errline'}">${companiesOk ? `✅ Land ho! Connected. Harpoon can read ${r.companies != null ? r.companies.toLocaleString('en-GB') + ' companies' : 'your companies'}.` : "❌ Harpoon can't read companies with this key."}</div><div class="checks">${list}</div>`;
    if (companiesOk) {
      S.token = token; S.source = 'hubspot'; await saveS();
      $('tokenIn').value = ''; drawHs();
      if (r.checks.every(c => c.ok)) $('hsDlg').close(); // something missing: leave the list up so you can see what
      await load(); render(); landHo();
      refresh();
    }
  } catch (e) {
    $('hsResult').innerHTML = `<p class="errline">❌ ${esc(e.message)}</p>`;
  } finally { $('testHs').disabled = false; }
}
async function disconnect() {
  S.token = ''; await saveS();
  await store.remove('cache'); logos.seen = {}; await saveLogos(); await forgetSignIn();
  warnings = []; errorMsg = '';
  drawHs(); say('HubSpot disconnected. Your target list is kept in case you reconnect.');
  await load(); render(); badge();
}
// ---------- Slack: one-click connect ----------
async function addToSlack() {
  if (!IS_EXT) return say('This is the online demo. Add to Slack works in the Chrome extension.');
  try { await startSlackSignIn(); } catch (e) { say(e.message); }
}
function drawSlack() {
  const on = !!S.webhook, to = S.slackTo;
  $('slackOff').hidden = on; $('slackOn').hidden = !on;
$('slackWhere').textContent = on ? `Posting to ${to && to.channel ? `${to.channel}${to.team ? ` in ${to.team}` : ''}` : 'your channel'}` : '';
  drawConns();
}
async function slackLinked(r) {
  if (r.ok && r.people) return matchCrew(true); // back from Match everyone to Slack
  if (r.ok) { S = await store.loadSettings(); drawSlack(); renderOnboard(); renderBanners(); if (r.fresh) openNotify(true); }
  $('slackResult').innerHTML = r.ok && !r.warn ? '' : `<p class="errline">❌ ${esc(r.error || r.warn)}</p>`;
  say(!r.ok ? r.error : r.warn ? `Slack is connected, but the hello message didn't arrive: ${r.warn}` : `Slack connected! Harpoon just said ahoy${S.slackTo && S.slackTo.channel ? ` in ${S.slackTo.channel}` : ''}.`);
}
// Every message is on from the start. This asks which ones you don't want: on its own right after Slack connects, and from Settings.
function openNotify(fresh) {
  const to = S.slackTo && S.slackTo.channel;
  $('nfTitle').textContent = fresh ? "Slack's aboard, Captain!" : 'Your Slack messages';
  $('nfIntro').textContent = `${fresh ? `These will now go out by themselves${to ? ` in ${to}` : ''}.` : `These go out by themselves${to ? ` in ${to}` : ''}.`} Untick any you don't want.`;
  drawNotify();
  if (!$('notifyDlg').open) $('notifyDlg').showModal();
}
function drawNotify() {
  const { daily, status, time } = S.schedule;
  $('nfWins').checked = !!S.wins; $('nfDaily').checked = !!daily; $('nfStatus').checked = status !== 'off'; $('nfLoss').checked = !!S.losses;
  $('nfDailyWhen').textContent = `Who to chase today, every weekday at ${time}`;
  $('nfStatusWhen').textContent = `The whole list in numbers, at ${time}`;
  $('nfFreq').hidden = status === 'off'; if (status !== 'off') $('nfFreq').value = status;
}
async function dropSlack() {
  S.webhook = ''; S.slackTo = null; await saveS(); await store.remove('slackPeople'); drawSlack(); renderOnboard();
  $('hookIn').value = ''; $('slackResult').innerHTML = '<p class="lbl2">Disconnected. Harpoon won\'t post to Slack any more.</p>';
}
async function testSlack() {
  const hook = $('hookIn').value.trim();
  await tryHook(hook, null);
}
// Post the hello message to a link, and keep the link only if it arrived.
async function tryHook(hook, slackTo) {
  $('slackResult').innerHTML = '<p class="lbl2">Sending a test message…</p>'; $('testSlack').disabled = true;
  try {
    await sendSlack(hook, helloSlack());
    const fresh = !S.webhook;
    S.webhook = hook; S.slackTo = slackTo; await saveS(); drawSlack(); renderOnboard();
    $('slackResult').innerHTML = '<p class="okline">✅ Message in a bottle delivered. Check your Slack channel.</p>';
    await setSchedule();
    if (fresh) openNotify(true);
  } catch (e) {
    $('slackResult').innerHTML = `<p class="errline">❌ ${esc(e.message)}</p>`;
  } finally { $('testSlack').disabled = false; }
}

// ---------- TV mode ----------
let tvTimers = [], wakeLock = null, mouseTimer;
async function tvStart() {
  $('tvDlg').close();
  document.body.classList.add('tv');
  try { await document.documentElement.requestFullscreen(); } catch { /* fine without */ }
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* not allowed here */ }
  const tick = () => { $('tvClock').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); renderStatus(); };
  tick();
  tvTimers.push(setInterval(tick, 20000));
  tvTimers.push(setInterval(() => { if (mode === 'live') refresh(); }, 10 * 60000));
  renderBoard(); renderLog();
  window.scrollTo(0, 0);
}
function tvStop() {
  if (!document.body.classList.contains('tv')) return;
  document.body.classList.remove('tv', 'mouse');
  tvTimers.forEach(clearInterval); tvTimers = [];
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderBoard(); renderLog();
}
document.addEventListener('visibilitychange', async () => {
  if (document.body.classList.contains('tv') && document.visibilityState === 'visible' && !wakeLock) {
    try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* ignore */ }
  }
});



// ---------- 🏆 deal won: the harpoon strikes and the confetti flies ----------
const celebrated = new Set(); // each win gets its big moment once per visit (hover the tile to see it again)
const CONFETTI = ['#6E3BD8', '#9A72F0', '#178A4C', '#F2B705', '#D23B3B', '#B06A00', '#43B3E0'];
const HARPOON_SVG = `<svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(135 60 60)"><path d="M5 60H103" stroke="#6E3BD8" stroke-width="7" stroke-linecap="round"/><path d="M8 55.5H16V64.5H8Z" fill="#6E3BD8"/><path d="M119 60C114 52 107 45.5 97.5 39.5C101 45 104 50.5 106 56.5H99V63.5H106.5L104.5 68.5C110 66.5 115 63.5 119 60Z" fill="#6E3BD8" stroke="#6E3BD8" stroke-width="1.4" stroke-linejoin="round"/></g></svg>`;
function celebrate(tw, delay = 0) {
  if (!tw || calmMotion()) return;
  setTimeout(() => {
    const h = document.createElement('span'); h.className = 'strike'; h.innerHTML = HARPOON_SVG; tw.appendChild(h);
    const tile = tw.querySelector('.tile');
    setTimeout(() => {
      if (tile) { tile.classList.remove('thud'); void tile.offsetWidth; tile.classList.add('thud'); }
      for (let i = 0; i < 46; i++) {
        const c = document.createElement('i'); c.className = 'confetti';
        const ang = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 110;
        c.style.cssText = `background:${CONFETTI[i % CONFETTI.length]};--dx:${(Math.cos(ang) * dist).toFixed(0)}px;--dy:${(Math.sin(ang) * dist * .8 - 50).toFixed(0)}px;--r:${(Math.random() * 720 - 360).toFixed(0)}deg;animation-delay:${Math.round(Math.random() * 120)}ms;${i % 3 === 0 ? 'border-radius:50%;width:7px;height:7px;' : ''}`;
        tw.appendChild(c); setTimeout(() => c.remove(), 1900);
      }
    }, 380);
    setTimeout(() => h.remove(), 2600);
  }, delay);
}
function celebrateWins() {
  let n = 0;
  Object.entries(watch.changes || {}).forEach(([key, c]) => {
    if (changeKind(c) !== 'won' || celebrated.has(key)) return;
    const tw = document.querySelector(`.tw[data-key="${CSS.escape(key)}"]`); if (!tw) return;
    celebrated.add(key);
    if (n === 0) { const a = accounts.find(x => x.key === key); if (a) say(`🏆 Deal won: ${a.name}! Harpoon struck true.`); }
    celebrate(tw, 500 + n++ * 900);
  });
}
// a few flames (hot) or snowflakes (cold) drift up out of the corner
function sprinkle(tw, h) {
  if (calmMotion() || tw.querySelector('.sprinkle')) return;
  const icon = h === 'hot' ? '🔥' : '❄️';
  [[-14, 0], [-38, 160], [-60, 320], [-26, 480], [-48, 640]].forEach(([right, delay], i) => {
    const s = document.createElement('span'); s.className = 'sprinkle'; s.textContent = icon;
    s.style.cssText = `right:${-right}px;animation-delay:${delay}ms;--sx:${(i % 2 ? 1 : -1) * (6 + i * 3)}px;font-size:${13 + (i % 3) * 3}px`;
    tw.appendChild(s); setTimeout(() => s.remove(), 1700 + delay);
  });
}
function calmMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

// ---------- re-ranking ----------
async function moveTo(key, rank) {
  const from = accounts.findIndex(a => a.key === key);
  if (from < 0 || !rank || isNaN(rank)) { render(); return; }
  const to = Math.max(1, Math.min(accounts.length, rank)) - 1;
  if (from === to) { render(); return; }
  const [a] = accounts.splice(from, 1); accounts.splice(to, 0, a);
  if (mode === 'demo') { demoState.order = accounts.map(x => x.origKey || x.key); await store.set({ demo: demoState }); }
  else if (mode === 'manual') { const byKey = Object.fromEntries(manualList.map(r => [r.key, r])); manualList = accounts.map(x => byKey[x.key]).filter(Boolean); await store.set({ manual: manualList }); }
  else { const byKey = Object.fromEntries(targets.map(t => [t.key, t])); targets = accounts.map(x => byKey[x.key]).filter(Boolean).concat(targets.filter(t => !accounts.some(x => x.key === t.key))); await saveTargets(); }
  render();
  say(`${a.name} is now #${to + 1}.`);
}

// ---------- the logo's party trick ----------
let quipBusy = false, quipIdx = -1;
function quips() {
  const r = buildRundown(accounts, S);
  const reds = accounts.filter(x => x.s === 'red').length;
  const lines = [
    'Hey! Not me. Harpoon the accounts!',
    "I'm the mascot, not a target account.",
    'Whale, whale, whale. Shouldn\'t you be prospecting?',
    'That tickles. Now go and book a meeting.',
    'Easy, captain. Save it for the big fish.',
    "I'm on your side. Your pipeline isn't.",
    'Nice aim. Now try it on a cold account.',
    'Ow. That\'s going in the ship\'s log.'
  ];
  if (r.next) lines.push(`Ouch! Go and harpoon ${r.next.name} instead. They're #${r.next.rank}.`);
  if (reds) lines.push(`${reds} whale${reds > 1 ? 's' : ''} nobody's contacted, and you're aiming at me?`);
  return lines;
}
function harpoonTheWhale(logo) {
  if (quipBusy) return;
  quipBusy = true;
  logo.classList.remove('go'); void logo.offsetWidth; logo.classList.add('go');
  const lines = quips();
  let i; do { i = Math.floor(Math.random() * lines.length); } while (lines.length > 1 && i === quipIdx);
  quipIdx = i;
  const old = document.querySelector('.quip'); if (old) old.remove();
  setTimeout(() => {
    const b = document.createElement('div'); b.className = 'quip'; b.setAttribute('role', 'status'); b.textContent = lines[i];
    logo.closest('.brandmark').appendChild(b);
    setTimeout(() => { b.remove(); }, 3200);
  }, 950);
  setTimeout(() => { logo.classList.remove('go'); quipBusy = false; }, 1700);
}

// ---------- splash! ----------
// A splash, made on the spot (no sound files): a deep plunk as it hits the water, a whoosh of spray, then bubbles.
let audio;
function splash(big = false) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime, dur = big ? 1.3 : 1.0, out = audio.destination;
    // the plunk: a low thump that drops in pitch
    const thump = audio.createOscillator(), tg = audio.createGain();
    thump.type = 'sine'; thump.frequency.setValueAtTime(big ? 150 : 180, t); thump.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    tg.gain.setValueAtTime(0.0001, t); tg.gain.exponentialRampToValueAtTime(big ? 0.55 : 0.45, t + 0.01); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    thump.connect(tg).connect(out); thump.start(t); thump.stop(t + 0.32);
    // the spray: filtered noise that sweeps down, with a second wave as the water falls back
    const buf = audio.createBuffer(1, Math.floor(audio.sampleRate * dur), audio.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    [[0, 1], [0.28, 0.55]].forEach(([at, size]) => {
      const noise = audio.createBufferSource(); noise.buffer = buf;
      const band = audio.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.7;
      band.frequency.setValueAtTime(2400, t + at); band.frequency.exponentialRampToValueAtTime(320, t + at + dur * size);
      const vol = audio.createGain();
      vol.gain.setValueAtTime(0.0001, t + at); vol.gain.exponentialRampToValueAtTime((big ? 0.6 : 0.48) * size, t + at + 0.025); vol.gain.exponentialRampToValueAtTime(0.0001, t + at + dur * size);
      noise.connect(band).connect(vol).connect(out); noise.start(t + at); noise.stop(t + at + dur * size);
    });
    // the bubbles
    for (let k = 0; k < (big ? 8 : 6); k++) {
      const o = audio.createOscillator(), g = audio.createGain(), st = t + 0.15 + k * 0.08 + Math.random() * 0.05, f = 400 + Math.random() * 600;
      o.type = 'sine'; o.frequency.setValueAtTime(f, st); o.frequency.exponentialRampToValueAtTime(f * 2.4, st + 0.07);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.11, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
      o.connect(g).connect(out); o.start(st); o.stop(st + 0.11);
    }
  } catch { /* no sound available: carry on quietly */ }
}
function diveEarly(w) {
  if (w.classList.contains('diving')) return;
  splash(true);
  const sea = w.parentElement, r = w.getBoundingClientRect(), sr = sea.getBoundingClientRect();
  // a splash where it went under
  const fx = document.createElement('span'); fx.className = 'splashfx';
  fx.style.left = (r.left - sr.left + r.width / 2) + 'px'; fx.style.top = (r.bottom - sr.top - 6) + 'px';
  fx.innerHTML = '<b></b>' + [[-18, -26], [-6, -34], [8, -30], [20, -22], [0, -18]].map(([x, y]) => `<i style="--dx:${x}px;--dy:${y}px"></i>`).join('');
  sea.appendChild(fx); setTimeout(() => fx.remove(), 900);
  // freeze it where it is, dive, then start a fresh swim from the right
  w.style.left = (r.left - sr.left) + 'px'; w.classList.add('diving');
  setTimeout(() => { w.classList.remove('diving'); w.style.left = ''; w.style.animation = 'none'; void w.offsetWidth; w.style.animation = ''; }, 2600);
}

// ---------- wiring ----------
function bind() {
  $('addBtn').onclick = () => { prepAdd(); showPane('paste'); updateCount(); $('addDlg').showModal(); };
  $('shareBtn').onclick = openShare;
  $('settingsBtn').onclick = openSettings;
  $('tvBtn').onclick = () => $('tvDlg').showModal();
  $('tvStart').onclick = tvStart;
  $('tvExit').onclick = tvStop;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') tvStop(); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) tvStop(); });
  document.addEventListener('mousemove', () => {
    if (!document.body.classList.contains('tv')) return;
    document.body.classList.add('mouse'); clearTimeout(mouseTimer); mouseTimer = setTimeout(() => document.body.classList.remove('mouse'), 2500);
  });

  // close buttons + click on backdrop
  document.querySelectorAll('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  });

  // anything with data-open (banners, empty state, share note)
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (!o) return;
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    if (o.dataset.open === 'settings') openSettings();
    if (o.dataset.open === 'settings-help') { openSettings(); setTimeout(() => { $('helpSec').open = true; $('helpSec').scrollIntoView({ block: 'start' }); }, 50); }
    if (o.dataset.open === 'add') $('addBtn').click();
    if (o.dataset.open === 'hubspot') { thenAdd = false; connectHubSpot(); }
    if (o.dataset.open === 'claude') openClaude(true);
    if (o.dataset.open === 'slack') {
      if (!S.webhook && IS_EXT) addToSlack();
      else if (!S.webhook) { openSettings(); setTimeout(() => { $('connSec').open = $('connSlack').open = true; $('connSlack').scrollIntoView({ block: 'start' }); }, 50); }
      else openShare();
    }
  });

  // wins and losses
  $('stats').addEventListener('click', e => { const b = e.target.closest('[data-over]'); if (b) openOver(b.dataset.over); });
  $('wlTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { wlTab = b.dataset.tab; drawWins(); } };
  $('wlList').addEventListener('click', e => {
    const w = e.target.closest('[data-why]'), h = e.target.closest('[data-hs]'), add = e.target.closest('[data-add]'), un = e.target.closest('[data-unnote]');
    if (add) openWhy(allClosed().filter(d => d.id === add.dataset.add), false, true);
    if (un) dropNote(un.dataset.unnote, +un.dataset.i);
    if (w) openWhy(allClosed().filter(d => d.id === w.dataset.why));
    if (h) copyWhy(h.dataset.hs);
  });
  $('whyForm').addEventListener('input', whyReady);
  $('whySave').onclick = saveWhy;
  $('whyDlg').addEventListener('close', () => { if (whyQueue.length && !whyAdd) whyLater = true; whyQueue = []; }); // closed without answering: ask again next time the board opens
  $('whyPeople').onclick = async e => {
    const b = e.target.closest('[data-me]'); if (!b) return;
    S.me = b.dataset.me; await saveS();
    whyQueue = S.me === '-' ? [] : whyQueue.filter(d => d.owner === S.me); whyTotal = whyQueue.length;
    if (whyQueue.length) return drawWhy();
    $('whyDlg').close(); say(S.me === '-' ? "Right you are. Harpoon won't ask you for reasons." : `Welcome aboard, ${S.me}. Nothing to add for now.`);
  };
  $('meIn').onchange = async () => { S.me = $('meIn').value; await saveS(); };

  // schedule (inside the Share window)
  const saved = (on, what) => say(!on ? `${what} off.` : S.webhook ? `${what} on.` : `${what} on. Add Slack so it can go out.`);
  $('msgTabs').onclick = (e) => { const b = e.target.closest('[data-msg]'); if (b) { msgKind = b.dataset.msg; drawMessage(); } };
  $('winSizes').onclick = (e) => { const b = e.target.closest('[data-size]'); if (b) { winSize = b.dataset.size; drawMessage(); } };
  $('winsIn').onchange = async () => { S.wins = $('winsIn').checked; await saveS(); drawSchedule(); saved(S.wins, 'Deal won celebrations'); };
  $('lossIn').onchange = async () => { S.losses = $('lossIn').checked; await saveS(); drawSchedule(); saved(S.losses, 'Deal lost'); };
  $('dailyIn').onchange = async () => { await setSchedule({ daily: $('dailyIn').checked }); saved(S.schedule.daily, 'Daily hunt'); };
  $('statusOn').onchange = async () => { await setSchedule({ status: $('statusOn').checked ? $('statusIn').value : 'off' }); saved(S.schedule.status !== 'off', 'Crew status'); };
  $('statusIn').onchange = async () => { await setSchedule({ status: $('statusIn').value }); saved(true, 'Crew status'); };
  $('nfWins').onchange = async () => { S.wins = $('nfWins').checked; await saveS(); };
  $('nfLoss').onchange = async () => { S.losses = $('nfLoss').checked; await saveS(); };
  $('nfDaily').onchange = () => setSchedule({ daily: $('nfDaily').checked });
  $('nfStatus').onchange = async () => { await setSchedule({ status: $('nfStatus').checked ? $('nfFreq').value : 'off' }); drawNotify(); };
  $('nfFreq').onchange = async () => { await setSchedule({ status: $('nfFreq').value }); drawNotify(); };
  $('nfDone').onclick = () => { $('notifyDlg').close(); const n = [S.wins, S.schedule.daily, S.schedule.status !== 'off', S.losses].filter(Boolean).length; say(n ? `${n} Slack message${n > 1 ? 's' : ''} on. Fair winds, Captain.` : 'All quiet. No Slack messages will go out.'); };
  $('shareTime').onchange = () => { if ($('shareTime').value) setSchedule({ time: $('shareTime').value }); };

  // sort
  document.querySelectorAll('#sortSeg button').forEach(b => b.onclick = async () => { S.sort = b.dataset.sort; await saveS(); render(); });

  // re-rank: drag a tile onto another, or type a number in list view
  let dragKey = null;
  $('grid').addEventListener('dragstart', e => { const tw = e.target.closest('.tw'); if (!tw) return; dragKey = tw.dataset.key; tw.classList.add('dragging'); $('pop').hidden = true; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragKey); } catch { /* ignore */ } });
  $('grid').addEventListener('dragend', () => { dragKey = null; document.querySelectorAll('.tw.dragging, .tw.drop-before').forEach(x => x.classList.remove('dragging', 'drop-before')); });
  $('grid').addEventListener('dragover', e => { const tw = e.target.closest('.tw'); if (!tw || !dragKey) return; e.preventDefault(); document.querySelectorAll('.tw.drop-before').forEach(x => x.classList.remove('drop-before')); if (tw.dataset.key !== dragKey) tw.classList.add('drop-before'); });
  $('grid').addEventListener('drop', e => { const tw = e.target.closest('.tw'); if (!tw || !dragKey) return; e.preventDefault(); const to = accounts.find(a => a.key === tw.dataset.key); if (to) moveTo(dragKey, to.rank); });
  $('tablewrap').addEventListener('change', e => { if (!e.target.classList.contains('rkin')) return; const key = e.target.closest('tr').dataset.key; moveTo(key, parseInt(e.target.value, 10)); });

  // the logo: hover and the whale gets harpooned, with a quip
  document.querySelectorAll('.brandmark .logo').forEach(l => {
    l.addEventListener('mouseenter', () => harpoonTheWhale(l));
    l.addEventListener('click', () => { splash(); harpoonTheWhale(l); });
  });
  // the whale swimming along the top: click it and it splashes and dives early
  const swimmer = document.querySelector('.sea .whale');
  if (swimmer) swimmer.addEventListener('click', () => diveEarly(swimmer));

  // filters, search, view
  document.querySelectorAll('.controls .chip.f').forEach(b => b.onclick = () => {
    filter = b.dataset.f; document.querySelectorAll('.controls .chip.f').forEach(x => x.setAttribute('aria-pressed', x === b)); renderBoard();
  });
  $('q').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); renderBoard(); });
  document.querySelectorAll('#viewSeg button').forEach(b => b.onclick = async () => { S.view = b.dataset.view; await saveS(); $('pop').hidden = true; render(); });
  $('updated').addEventListener('click', e => { if (e.target.id === 'refreshBtn') refresh(); });

  // board clicks + hover cards
  const board = $('page');
  board.addEventListener('click', e => {
    const pic = e.target.closest('[data-logo]'); if (pic) { e.preventDefault(); return openLogo(pic.dataset.logo); }
    const act = e.target.closest('[data-act]'); if (!act) return;
    const key = act.dataset.key || (act.closest('[data-key]') && act.closest('[data-key]').dataset.key);
    if (act.dataset.act === 'remove') { e.preventDefault(); removeAccount(key); }
    if (act.dataset.act === 'link') openLink(key);
    if (act.dataset.act === 'open') openDemoNote(key);
    if (act.dataset.act === 'edit') { e.preventDefault(); $('pop').hidden = true; openEdit(key); }
    if (act.dataset.act === 'sandbox') setSandbox(false);
    if (act.dataset.act === 'seen-all') markSeen(Object.keys(watch.changes || {}));
  });
  // linger on a tile and it reacts: a won whale gets the harpoon (after a second, so it doesn't fire on every pass),
  // a hot whale sends up a few flames, a cold one a few snowflakes
  let overTw = null, lingerTimer;
  const stopLinger = () => { overTw = null; clearTimeout(lingerTimer); };
  $('grid').addEventListener('mouseover', e => {
    const tw = e.target.closest('.tw'); if (!tw) { stopLinger(); return; } showCard(tw);
    if (tw === overTw) return;
    stopLinger(); overTw = tw;
    const a = accounts.find(x => x.key === tw.dataset.key); if (!a) return;
    const h = heat(a, S);
    if (a.s === 'won') lingerTimer = setTimeout(() => { if (overTw === tw && !tw.querySelector('.strike')) celebrate(tw); }, 1100);
    else if (h) lingerTimer = setTimeout(() => { if (overTw === tw) sprinkle(tw, h); }, 600);
  });
  $('grid').addEventListener('mouseleave', stopLinger);
  $('grid').addEventListener('focusin', e => { const tw = e.target.closest('.tw'); if (tw) showCard(tw); });
  const hideCard = () => { $('pop').hidden = true; $('segtip').hidden = true; };
  // the whales-to-hunt bar: hover a colour to see how many whales it is
  $('stats').addEventListener('mouseover', e => {
    const i = e.target.closest('.bar i[data-tip]'), tip = $('segtip');
    const tile = e.target.closest('[data-over]');
    if (tile && !i) showStat(tile); else $('stip').hidden = true;
    if (!i) { tip.hidden = true; return; }
    tip.innerHTML = `${esc(i.dataset.tip)}<small>${esc(i.dataset.plain)}</small>`; tip.hidden = false;
    const pr = $('page').getBoundingClientRect(), r = i.getBoundingClientRect();
    const mid = r.left + r.width / 2 - pr.left, half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(mid, half + 8), pr.width - half - 8); // keep it on the page, point the arrow at the colour
    tip.style.left = x + 'px'; tip.style.top = (r.top - pr.top) + 'px'; tip.style.setProperty('--ax', (mid - x) + 'px');
  });
  $('stats').addEventListener('mouseleave', () => { $('segtip').hidden = $('stip').hidden = true; });
  $('stats').addEventListener('focusin', e => { const t = e.target.closest('[data-over]'); if (t && t.matches(':focus-visible')) showStat(t); });
  $('stats').addEventListener('focusout', () => { $('stip').hidden = true; });
  $('grid').addEventListener('mouseout', e => { const from = e.target.closest('.tw'); if (from && (!e.relatedTarget || !from.contains(e.relatedTarget))) { hideCard(); markSeen(from.dataset.key); } });
  $('grid').addEventListener('mouseleave', hideCard);
  $('grid').addEventListener('click', hideCard);
  window.addEventListener('scroll', hideCard, { passive: true });
  window.addEventListener('blur', hideCard);
  document.addEventListener('visibilitychange', hideCard);
  $('grid').addEventListener('focusout', () => { $('pop').hidden = true; });

  // add accounts
  document.querySelectorAll('#addTabs button').forEach(b => b.onclick = () => showPane(b.dataset.pane));
  $('findBtn').onclick = () => runLines($('addText').value.split(/\r?\n/));
  $('pullBtn').onclick = async () => {
    $('pullBtn').disabled = true;
    try {
      const hits = mode === 'live' ? await hubspot.targetAccounts(S.token) : await demoTargetAccounts();
      rows = hits.map(h => ({ raw: h.name, hits: [h], exact: true, choice: 0 }));
      const fresh = rows.filter(r => rowState(r) === 'add').length, all = hits.total || hits.length;
      pickNote = '';
      if (fresh > START) { // a long list: never pull it all in by accident
        rows.sort((a, b) => a.raw.localeCompare(b.raw)); rows.forEach(r => { r.off = true; });
        pickNote = `<b>HubSpot has ${all} target accounts.</b> Tick the ones that matter most. About ${START} is a great start, and ${CAP} is the most Harpoon holds.${all > hits.length ? ` These are the first ${hits.length}. If one is missing, add it under Paste names.` : ''}`;
      }
      if (!hits.length) $('results').innerHTML = '<p class="lbl2">No companies are ticked as "Target account" in your HubSpot yet.</p>';
      else drawResults();
    } catch (e) { $('results').innerHTML = `<p class="errline">${esc(e.message)}</p>`; }
    finally { $('pullBtn').disabled = false; }
  };
  $('csvFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { const vals = parseCSV(rd.result); $('addText').value = vals.join('\n'); showPane('paste'); runLines(vals); };
    rd.readAsText(f);
    e.target.value = '';
  });
  $('confirmAdd').onclick = confirmAdd;

  // link
  $('linkFind').onclick = linkSearch;
  $('linkQ').addEventListener('keydown', e => { if (e.key === 'Enter') linkSearch(); });
  $('linkResults').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) pickLink(+b.dataset.pick); });

  // share
  $('sendNow').onclick = sendNow;
  $('snapHide').onchange = drawSnap;
  $('snapCopy').onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': snapshotBlob($('snapCanvas')) })]); say('Image copied. Paste it into Slack, an email, Teams or LinkedIn.'); }
    catch { say("Couldn't copy the image here. Use Download image instead."); }
  };
  $('snapSave').onclick = async () => {
    const blob = await snapshotBlob($('snapCanvas'));
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `harpoon-whales-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    say('Saved to your Downloads folder.');
  };
  $('copyRecap').onclick = async () => {
    const text = plainText(message());
    try { await navigator.clipboard.writeText(text); say('Copied. Paste it into an email, Teams or your 1:1 notes.'); }
    catch { const r = document.createRange(); r.selectNodeContents($('sharePreview')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); say('Selected. Press Cmd+C (or Ctrl+C) to copy.'); }
  };

  // settings
  $('signHs').onclick = signInHubSpot;
  $('testHs').onclick = testHs;
  $('openKeys').onclick = openKeyPage;
  document.querySelectorAll('#scopes .scope').forEach(b => b.onclick = () => copyScope(b));
  $('hsDlg').addEventListener('close', putSizeBack);
  $('useKey').onclick = () => { thenAdd = false; connectHubSpot(true); };
  $('tokenIn').addEventListener('paste', () => setTimeout(testHs, 0)); // paste the key and you're in: no second press
  $('disconnect').onclick = disconnect;
  $('testSlack').onclick = testSlack;
  $('addSlack').onclick = $('slackChange').onclick = addToSlack;
  $('slackPick').onclick = () => openNotify(false);
  $('slackHello').onclick = () => tryHook(S.webhook, S.slackTo);
  $('slackDrop').onclick = dropSlack;
  $('mentionsIn').onchange = async () => { S.mentions = $('mentionsIn').checked; await saveS(); };
  const num = (id, key, min, max) => $(id).onchange = async () => {
    const v = Math.max(min, Math.min(max, parseInt($(id).value, 10) || S[key])); $(id).value = v; S[key] = v; await saveS(); render();
  };
  num('hotT', 'hotTouches', 1, 99); num('hotD', 'hotDays', 1, 365); num('coldD', 'coldDays', 1, 999);
  $('coIn').onchange = async () => { S.company = $('coIn').value.trim(); await saveS(); render(); };
  $('curIn').onchange = async () => { S.currency = $('curIn').value; await saveS(); render(); };
  $('skinIn').onchange = async () => { S.skin = $('skinIn').value; document.body.dataset.skin = S.skin; await saveS(); };
  $('huntIn').onchange = async () => { S.hunting = $('huntIn').value; await saveS(); render(); };
  document.querySelectorAll('input[name="src"]').forEach(i => i.onclick = async () => {
    if (i.value === 'hubspot' && !S.token && IS_EXT) { $('addDlg').close(); thenAdd = true; return connectHubSpot(); }
    if (i.value === (mode === 'manual' ? 'manual' : 'hubspot')) return;
    await setSource(i.value); $('addBtn').click();
  });
  $('stagesIn').onchange = async () => {
    const list = [...new Set($('stagesIn').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean))].slice(0, 12);
    S.stages = list.length ? list : HUBSPOT_STAGES; $('stagesIn').value = S.stages.join('\n'); await saveS();
    if (mode === 'manual') { accounts = manualAccounts(manualList, S); render(); }
    say('Deal stages saved.');
  };
  $('stagesReset').onclick = async () => { S.stages = HUBSPOT_STAGES; $('stagesIn').value = S.stages.join('\n'); await saveS(); if (mode === 'manual') { accounts = manualAccounts(manualList, S); render(); } say("Back to HubSpot's default stages."); };
  // edit a whale (manual mode)
  document.querySelectorAll('input[name="edS"]').forEach(i => i.onchange = drawEditStatus);
  $('mateAdd').onclick = () => { const f = $('mateForm'); f.hidden = !f.hidden; $('mateAdd').setAttribute('aria-expanded', String(!f.hidden)); $('mateErr').textContent = ''; if (!f.hidden) $('mateMail').focus(); };
  $('mateSave').onclick = addMate; $('mateMatch').onclick = () => matchCrew(true);
  $('mateForm').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); addMate(); } });
  $('edSave').onclick = saveEdit;
  $('logoFile').onchange = async () => {
    const f = $('logoFile').files[0]; if (!f) return;
    const got = f.size > 8e6 ? { d: '' } : await tidyLogo(f);
    $('logoErr').textContent = got.d ? '' : "That picture didn't work. Try a PNG or JPG of the logo.";
    if (got.d) { logoPick = got; drawLogoPick(); }
  };
  $('logoHub').onclick = () => { logoPick = undefined; drawLogoPick(); };
  $('logoLetter').onclick = () => { logoPick = 'letter'; drawLogoPick(); };
  $('logoSave').onclick = saveLogo;
  $('editDlg').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); saveEdit(); } });
  $('clearBoard').onclick = async () => {
    const n = accounts.length; if (!n || mode === 'demo') return;
    $('settingsDlg').close();
    if (!await askConfirm(`Throw back all ${n} whale${n > 1 ? 's' : ''}?`, 'Every whale comes off the board, so you can start again.', 'Clear them all')) return;
    if (mode === 'manual') {
      const before = manualList.slice(); manualList = []; await saveManual(); render(); badge();
      say(`Cleared ${n} whale${n > 1 ? 's' : ''}. A clean deck, Captain.`, async () => { manualList = before; await saveManual(); render(); badge(); });
    } else {
      const before = targets.slice(), beforeAcc = accounts.slice(); targets = []; accounts = []; await saveTargets(); render(); badge();
      say(`Cleared ${n} whale${n > 1 ? 's' : ''}. A clean deck, Captain.`, async () => { targets = before; accounts = beforeAcc; await saveTargets(); render(); badge(); });
    }
  };
  $('sandBtn').onclick = () => setSandbox(!sandbox);
  $('clTry').onclick = () => setSandbox(true);
  $('clLink').onclick = () => { $('settingsDlg').close(); openClaude(); };
  $('clOpenIt').onclick = () => openClaude();
  $('clDrop').onclick = async () => { $('clDrop').disabled = true; await chrome.runtime.sendMessage({ type: 'claude-off' }).catch(() => {}); $('clDrop').disabled = false; say('Claude disconnected, and the online copy of your board is deleted.'); };
  $('clGoIt').onclick = () => window.open(ADD_TO_CLAUDE, '_blank', 'noopener');
  $('clSkipIt').onclick = async () => { S.claudeSkipped = true; await saveS(); $('claudeDlg').close(); renderOnboard(); };
  $('clCopy').onclick = async () => { try { await navigator.clipboard.writeText(CLAUDE_ADDRESS); say('Copied. In Claude: Settings, Connectors, Add custom connector, and paste it in.'); } catch { say(CLAUDE_ADDRESS); } };
  $('resetDemo').onclick = async () => { demoState = {}; await saveDemo(); render(); badge(); say('Demo board reset: Whale A and the other 7 whales are back.'); };
}
