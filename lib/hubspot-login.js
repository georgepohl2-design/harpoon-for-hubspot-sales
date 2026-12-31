// The one-click "Connect HubSpot" sign-in: press the button, pick your HubSpot account, done.
// HubSpot's answer goes through Harpoon's small sign-in helper (hubspot-signin/worker.js), which stores nothing.
// The sign-in itself is kept in chrome.storage on this computer only.

// Both are public, not secrets. While either is empty the button stays hidden and Harpoon asks for a HubSpot key instead.
const CLIENT_ID = '1fc8b6ad-c8ab-483e-b5b1-dadfc07b854e';
const HELPER = 'https://harpoon-signin.georgepohl2.workers.dev';

const RETURN_TO = 'https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/open/';
const SCOPES = ['oauth', 'crm.objects.companies.read', 'crm.objects.deals.read', 'crm.objects.owners.read', 'crm.objects.contacts.read', 'crm.objects.emails.read'];

export const canSignIn = !!(CLIENT_ID && HELPER);
export const SIGNED_IN = 'signed-in'; // what settings.token says when you signed in instead of pasting a key

/** Opens HubSpot's "pick your account" page. */
export async function startHubSpotSignIn() {
  const state = 'hs-' + [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
  await chrome.storage.session.set({ hsAuth: { state, at: Date.now() } });
  await chrome.tabs.create({ url: `https://app.hubspot.com/oauth/authorize?${new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: RETURN_TO, scope: SCOPES.join(' '), state })}` });
}

/** Back from HubSpot: swaps its one-off code for the sign-in. */
export async function finishHubSpotSignIn({ code, state, error }) {
  const { hsAuth: a } = await chrome.storage.session.get('hsAuth');
  if (!a || !state || a.state !== state || Date.now() - a.at > 15 * 60e3) throw new Error('That HubSpot sign-in has expired. Press Connect HubSpot again.');
  await chrome.storage.session.remove('hsAuth'); // works once
  if (error || !code) throw new Error(error === 'access_denied' ? 'HubSpot sign-in was cancelled. Press Connect HubSpot to try again.' : `HubSpot said no (${error || 'no answer'}). Press Connect HubSpot to try again.`);
  await keep(await ask({ code }));
}

/** A key that works right now. HubSpot's last 30 minutes, so this renews it when it's about to run out. */
export async function accessToken({ not = '' } = {}) {
  return navigator.locks.request('harpoon-hubspot-sign-in', async () => { // the board and the background never renew at the same time
    const { hsLogin: h } = await chrome.storage.local.get('hsLogin');
    if (!h) throw signedOut();
    if (h.access !== not && h.until > Date.now() + 60e3) return h.access;
    return keep(await ask({ refresh_token: h.renew }));
  });
}

export const forgetSignIn = () => chrome.storage.local.remove('hsLogin');

async function keep(d) {
  await chrome.storage.local.set({ hsLogin: { access: d.access_token, renew: d.refresh_token, until: Date.now() + (d.expires_in || 1800) * 1000 } });
  return d.access_token;
}
function signedOut() { return Object.assign(new Error('HubSpot has signed Harpoon out. Press Connect HubSpot in Settings.'), { code: 'auth' }); }

async function ask(body) {
  let res, d;
  try {
    res = await fetch(HELPER + '/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    d = await res.json();
  } catch {
    throw Object.assign(new Error("Couldn't reach HubSpot's sign-in. Check your internet connection and try again."), { code: 'network' });
  }
  if (res.status === 400 && body.refresh_token) throw signedOut();
  if (!res.ok || !d.access_token) throw Object.assign(new Error(`HubSpot said no (${d.error || res.status}). Press Connect HubSpot to try again.`), { code: 'http' });
  return d;
}
