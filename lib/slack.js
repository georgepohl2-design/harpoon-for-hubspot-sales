// Everything Harpoon does with Slack: the one-click "Add to Slack" sign-in, and posting to the channel you picked.
// The channel's link is kept in chrome.storage on this computer only.

// Harpoon's public Slack app ID. It isn't a secret: every "Add to Slack" button shows it.
const CLIENT_ID = '12996662884164.13002869011956';
// Slack sends you back to this page after you press Allow. Harpoon picks up the answer there and closes it.
const RETURN_TO = 'https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/open/';

const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

/** Opens Slack's "pick a channel, press Allow" page. There's no secret key in Harpoon: a one-off code made here
 *  (PKCE) proves the answer came back to the same Harpoon that asked. */
export async function startSlackSignIn() {
  const verifier = random(), state = random();
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  await chrome.storage.session.set({ slackAuth: { verifier, state, at: Date.now() } });
  const q = new URLSearchParams({ client_id: CLIENT_ID, scope: 'incoming-webhook', redirect_uri: RETURN_TO, state, code_challenge: challenge, code_challenge_method: 'S256' });
  await chrome.tabs.create({ url: `https://slack.com/oauth/v2/authorize?${q}` });
}

/** Swaps Slack's one-off answer for the channel's link. Harpoon keeps only that link and the channel's name. */
export async function finishSlackSignIn({ code, state, error }) {
  const { slackAuth: a } = await chrome.storage.session.get('slackAuth');
  if (!a || !state || a.state !== state || Date.now() - a.at > 15 * 60e3) throw new Error('That Slack sign-in has expired. Press Add to Slack again.');
  await chrome.storage.session.remove('slackAuth'); // works once
  if (error || !code) throw new Error(error === 'access_denied' ? 'Slack sign-in was cancelled. Press Add to Slack to try again.' : `Slack said no (${error || 'no answer'}).`);
  let d;
  try {
    const res = await fetch('https://slack.com/api/oauth.v2.access', { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, code, code_verifier: a.verifier, redirect_uri: RETURN_TO }) });
    d = await res.json();
  } catch {
    throw new Error("Couldn't reach Slack. Check your internet connection and try again.");
  }
  const w = d.incoming_webhook;
  if (!d.ok || !w || !w.url) throw new Error(`Slack said no (${d.error || 'no channel was picked'}). Press Add to Slack to try again.`);
  return { webhook: w.url, slackTo: { channel: w.channel || '', team: (d.team && d.team.name) || '' } };
}

async function post(webhook, body) {
  try {
    return await fetch(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Couldn't reach Slack. Check your internet connection and try again.");
  }
}

/** Posts a message ({ text, blocks, attachments, plain }) to the channel. */
export async function sendSlack(webhook, { plain, ...msg }) {
  if (!/^https:\/\/hooks\.slack\.com\//.test(webhook || '')) {
    throw new Error('That doesn\'t look like a Slack webhook link. It should start with https://hooks.slack.com/');
  }
  let res = await post(webhook, msg);
  let body = res.ok ? '' : await res.text().catch(() => '');
  // If Slack can't show the designed version (say, a whale picture won't load), send the simple one instead of nothing.
  if (res.status === 400 && plain && !/no_text|no_team|user_not_found/.test(body)) {
    res = await post(webhook, { text: plain });
    body = res.ok ? '' : await res.text().catch(() => '');
  }
  if (!res.ok) {
    if (res.status === 404 || res.status === 410 || /no_service|channel_not_found|invalid_token/.test(body)) throw new Error('Slack says this connection no longer works. Connect Slack again in Settings.');
    throw new Error(`Slack said no (error ${res.status}${body ? ': ' + body : ''}).`);
  }
  return true;
}
