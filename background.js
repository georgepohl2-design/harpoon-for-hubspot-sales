// Harpoon's background worker:
//  - clicking the whale in the toolbar opens the board in its own full-size tab (or jumps to it)
//  - sends the scheduled Slack messages (daily hunt, crew status), catching up if Chrome was closed
//  - looks for deals won and lost every minute and tells Slack, asking the owner why if HubSpot doesn't say
//  - keeps the red number on the toolbar whale up to date: how many whales changed status since you last looked
//    (checks HubSpot once an hour while Chrome is open)
//  - handles "Open the target account list in Harpoon" links from Slack
//  - while Claude is linked, keeps its copy of the board fresh and picks up what Claude was asked to add

import * as store from './lib/store.js';
import { nextDue, dueKinds, scheduleOn, buildRundown, dailyToSlack, statusToSlack, winToSlack, lossToSlack, helloSlack, trackChanges, stateOf } from './lib/model.js';
import { demoAccounts, demoWatch } from './lib/demo.js';
import { manualAccounts } from './lib/manual.js';
import * as hubspot from './lib/hubspot.js';
import { finishHubSpotSignIn, SIGNED_IN } from './lib/hubspot-login.js';
import { sendSlack, finishSlackSignIn } from './lib/slack.js';
import { allowClaude, syncClaude, forgetClaude, isAllowPage } from './lib/claude.js';

const BOARD = chrome.runtime.getURL('board.html');
const ALARM = 'harpoon-notify';
const WATCH = 'harpoon-watch'; // hourly look at HubSpot for whales that changed status
const WINS = 'harpoon-wins';   // every minute: has anyone landed a whale, or lost one?

async function openBoard() {
  try {
    const ctx = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [BOARD] });
    const tab = ctx.find(c => c.tabId >= 0);
    if (tab) {
      await chrome.tabs.update(tab.tabId, { active: true });
      if (tab.windowId >= 0) await chrome.windows.update(tab.windowId, { focused: true });
      return;
    }
  } catch { /* older Chrome: just open a new tab */ }
  await chrome.tabs.create({ url: BOARD });
}

chrome.action.onClicked.addListener(openBoard);

// The badge: how many whales changed status (won, contacted, not contacted, hot, cold) since you last looked.
async function setBadge(count) {
  await chrome.action.setBadgeBackgroundColor({ color: '#D23B3B' });
  await chrome.action.setBadgeText({ text: count ? String(count) : '' });
  await chrome.action.setTitle({ title: count ? `Harpoon: ${count} whale${count > 1 ? 's' : ''} changed status. Open the board to see what changed.` : 'Harpoon' });
}

async function badgeFromStore() {
  const settings = await store.loadSettings();
  if (settings.token || settings.source === 'manual') { const { watch = {} } = await store.get('watch'); return setBadge(Object.keys(watch.changes || {}).length); }
  const { demo = {} } = await store.get('demo');
  return setBadge(Object.keys(demoWatch(demoAccounts(demo), demo, a => stateOf(a, settings)).changes).length);
}

async function currentAccounts(settings) {
  if (settings.source === 'manual') { // no CRM: the whales you keep up to date on the board
    const { manual = [] } = await store.get('manual');
    return { accounts: manualAccounts(manual, settings), demo: false };
  }
  if (settings.token) {
    const { targets = [] } = await store.get('targets');
    const r = await hubspot.refresh(settings.token, targets);
    const { watch: stored } = await store.get('watch');
    const watch = trackChanges(r.accounts, stored || {}, settings);
    await store.set({ cache: { at: Date.now(), accounts: r.accounts, warnings: r.warnings, portal: r.portal, titles: r.titles }, watch });
    return { accounts: r.accounts, demo: false };
  }
  const { demo = {} } = await store.get('demo');
  return { accounts: demoAccounts(demo), demo: true };
}

// One message per slot: if the alarm and the catch-up both wake up when Chrome opens, they share the same send.
let sending = null;
const sendOnce = at => (sending ||= sendScheduled(at).finally(() => { sending = null; }));

async function sendScheduled(at) {
  const settings = await store.loadSettings();
  if (!settings.webhook || !scheduleOn(settings.schedule)) return;
  const { accounts, demo } = await currentAccounts(settings);
  if (demo || !accounts.length) return; // no whales of your own yet: never send the made-up ones to the team
  const r = buildRundown(accounts, settings);
  for (const kind of dueKinds(settings.schedule, at)) {
    const msg = (kind === 'status' ? statusToSlack : dailyToSlack)(r, settings);
    if (!msg.quiet) await sendSlack(settings.webhook, msg); // a daily hunt with nothing in it stays in the harbour
  }
  await store.set({ notify: { ...(await store.get('notify')).notify, lastSent: Date.now() } });
  await badgeFromStore();
}

// Once an hour: read the whales, note any that changed status and update the badge. Never for the made-up demo whales.
async function watchCheck() {
  const settings = await store.loadSettings();
  if (!settings.token && settings.source !== 'manual') return;
  try { await currentAccounts(settings); } catch { /* offline or HubSpot hiccup: try again next hour */ }
  await badgeFromStore();
}

// Every minute: one small search for deals won or lost since the last look. Each goes to Slack straight away, once.
let looking = null;
const winCheck = () => (looking ||= lookForWins().catch(() => { /* offline, HubSpot or Slack hiccup: look again in a minute */ }).finally(() => { looking = null; }));
async function lookForWins() {
  const settings = await store.loadSettings();
  if (!settings.webhook || !(settings.wins || settings.losses) || !settings.token || settings.source === 'manual') return store.remove('winLog');
  const { targets = [] } = await store.get('targets');
  const ids = targets.filter(t => t.id).map(t => t.id);
  const at = Date.now();
  let { winLog } = await store.get('winLog');
  if (!winLog) { winLog = { from: new Date(at).setUTCHours(0, 0, 0, 0), since: at, told: [] }; await store.set({ winLog }); } // old deals aren't news
  if (!ids.length) return;
  const deals = await hubspot.closedSince(settings.token, winLog.since - 300000, ids, winLog.told); // 5 minutes of overlap: HubSpot's search can lag
  for (const w of deals) {
    if ((w.won ? settings.wins : settings.losses) && (!w.closed || w.closed >= winLog.from)) await sendSlack(settings.webhook, (w.won ? winToSlack : lossToSlack)({ ...w, rank: targets.findIndex(t => String(t.id) === w.companyId) + 1 }, settings));
    winLog.told = [...winLog.told, w.id].slice(-500);
    await store.set({ winLog });
  }
  await store.set({ winLog: { ...winLog, since: at } });
  if (deals.length) await watchCheck(); // bring the board and the toolbar number up to date too
}
const startWatch = () => { chrome.alarms.create(WATCH, { periodInMinutes: 60, delayInMinutes: 1 }); chrome.alarms.create(WINS, { periodInMinutes: 1 }); };

// Claude: every 10 minutes in the background, straight after the board changes, and every few seconds while the board is open (it asks).
const claudeSync = () => syncClaude(watchCheck);
async function claudeCheck() {
  const { claudeLink, claudeBin } = await store.get(['claudeLink', 'claudeBin']);
  if (claudeBin || (claudeLink && Date.now() - (claudeLink.checked || 0) > 9.5 * 60e3)) await claudeSync();
}
let soon = 0;
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== 'local' || !['targets', 'manual', 'cache', 'reasons', 'notes', 'claudeNotes', 'settings'].some(k => ch[k])) return;
  clearTimeout(soon); soon = setTimeout(claudeSync, 1500); // a few changes in a row go as one
});

async function reschedule() {
  const settings = await store.loadSettings();
  await chrome.alarms.clear(ALARM);
  const due = nextDue(settings.schedule);
  const { notify = {} } = await store.get('notify');
  await store.set({ notify: { ...notify, nextDue: due } });
  if (due) await chrome.alarms.create(ALARM, { when: due });
}

// If Chrome was closed when a notification was due, send it as soon as Chrome opens again.
async function catchUp() {
  const { notify = {} } = await store.get('notify');
  if (notify.nextDue && Date.now() > notify.nextDue && !(notify.lastSent >= notify.nextDue)) {
    try { await sendOnce(notify.nextDue); } catch (e) { await store.set({ notify: { ...notify, lastError: String(e.message || e), lastErrorAt: Date.now() } }); }
  }
  await reschedule();
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === WATCH) { await watchCheck(); return; }
  if (alarm.name === WINS) { await Promise.all([winCheck(), claudeCheck()]); return; }
  if (alarm.name !== ALARM) return;
  const { notify: before = {} } = await store.get('notify');
  if (before.lastSent >= alarm.scheduledTime) return; // the catch-up already sent this one
  try { await sendOnce(alarm.scheduledTime); }
  catch (e) {
    const { notify = {} } = await store.get('notify');
    await store.set({ notify: { ...notify, lastError: String(e.message || e), lastErrorAt: Date.now() } });
  }
  await reschedule();
});

chrome.runtime.onStartup.addListener(async () => { startWatch(); await badgeFromStore(); await catchUp(); });
chrome.runtime.onInstalled.addListener(async () => { // also runs after a Chrome or Harpoon update
  await catchUp(); // sends a message missed while Chrome was closed, then sets the next one
  startWatch();
  await badgeFromStore();
});

// Back from "Add to Slack": save the channel, say hello in it, and start the schedule. The board hears about it through 'slackLink'.
async function slackAnswer(msg) {
  try {
    const link = await finishSlackSignIn(msg);
    if (link.people) { await store.set({ slackPeople: link.people }); await store.set({ slackLink: { at: Date.now(), ok: true, people: true } }); return; }
    const { settings = {} } = await store.get('settings');
    await store.set({ settings: { ...settings, ...link, slackSkipped: false } });
    await reschedule();
    let warn = '';
    try { await sendSlack(link.webhook, helloSlack()); } catch (e) { warn = e.message; }
    await store.set({ slackLink: { at: Date.now(), ok: true, warn, fresh: !settings.webhook } });
    winCheck(); // start looking for wins from now
  } catch (e) {
    await store.set({ slackLink: { at: Date.now(), ok: false, error: e.message } });
  }
}

// Back from HubSpot after "Connect HubSpot": keep the sign-in and tell the board.
async function hubspotAnswer(msg) {
  try {
    await finishHubSpotSignIn(msg);
    const { settings = {} } = await store.get('settings');
    await store.set({ settings: { ...settings, token: SIGNED_IN, source: 'hubspot' } });
    await store.set({ hsLink: { at: Date.now(), ok: true } });
  } catch (e) {
    await store.set({ hsLink: { at: Date.now(), ok: false, error: e.message } });
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || !msg.type) return;
  if (msg.type === 'reschedule') { reschedule().then(() => reply({ ok: true })); return true; }
  if (msg.type === 'badge') { setBadge(msg.count || 0).then(() => reply({ ok: true })); return true; }
  if (msg.type === 'claude-allow') { // only from the helper's own page, and with what that page was opened with
    if (sender.frameId !== 0 || !isAllowPage(sender.url)) { reply({ error: 'Start from Harpoon: press Link Claude in Settings.' }); return; }
    allowClaude(sender.url).then(to => reply({ to }), e => reply({ error: e.message })); return true;
  }
  if (msg.type === 'claude-sync') { claudeSync().then(() => reply({ ok: true })); return true; }
  if (msg.type === 'claude-off') { forgetClaude().then(() => reply({ ok: true })); return true; }
  const done = () => { if (sender.tab && sender.tab.id >= 0) chrome.tabs.remove(sender.tab.id); reply({ ok: true }); };
  if (msg.type === 'open-board') { openBoard().then(done); return true; }
  if (msg.type === 'hubspot-answer') { hubspotAnswer(msg).then(openBoard).then(done); return true; }
  if (msg.type === 'slack-answer') { slackAnswer(msg).then(openBoard).then(done); return true; }
});
