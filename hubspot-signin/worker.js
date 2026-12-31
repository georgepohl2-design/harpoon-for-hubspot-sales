// Harpoon's HubSpot sign-in helper (a free Cloudflare Worker).
//
// Why it exists: when you press "Connect HubSpot", HubSpot only finishes the sign-in for someone who knows the app's
// secret. A secret can't live inside a Chrome extension, where anyone could read it, so it lives here.
//
// What it does: takes HubSpot's one-off code (or a renewal) from Harpoon, adds the secret, asks HubSpot, passes the answer back.
// What it never does: store anything, log anything, or see any of your companies or deals. Harpoon reads those straight from HubSpot.
//
// Settings in Cloudflare: HUBSPOT_CLIENT_ID (text), HUBSPOT_CLIENT_SECRET (secret), EXTENSION_ID (text, once Harpoon is in the store).

const TOKEN_URL = 'https://api.hubspot.com/oauth/2026-09/token';
const RETURN_TO = 'https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/open/';

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const ours = env.EXTENSION_ID ? origin === `chrome-extension://${env.EXTENSION_ID}` : /^chrome-extension:\/\/[a-p]{32}$/.test(origin);
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (ours) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST' });
    const answer = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers });

    if (!ours) return answer(403, { error: 'not_harpoon' });
    if (req.method === 'OPTIONS') return answer(204);
    if (req.method !== 'POST' || new URL(req.url).pathname !== '/token') return answer(404, { error: 'not_found' });

    let ask;
    try { ask = JSON.parse((await req.text()).slice(0, 5000)); } catch { return answer(400, { error: 'bad_request' }); }
    const text = v => typeof v === 'string' && v.length > 0;
    if (!ask || (!text(ask.code) && !text(ask.refresh_token))) return answer(400, { error: 'bad_request' });

    const form = new URLSearchParams({ client_id: env.HUBSPOT_CLIENT_ID, client_secret: env.HUBSPOT_CLIENT_SECRET });
    if (text(ask.code)) { form.set('grant_type', 'authorization_code'); form.set('code', ask.code); form.set('redirect_uri', RETURN_TO); }
    else { form.set('grant_type', 'refresh_token'); form.set('refresh_token', ask.refresh_token); }

    let res, d;
    try { res = await fetch(TOKEN_URL, { method: 'POST', body: form }); d = await res.json(); } catch { return answer(502, { error: 'hubspot_unreachable' }); }
    if (!res.ok || !d.access_token) return answer(res.status >= 400 && res.status < 500 && res.status !== 429 ? 400 : 502, { error: String(d.error || d.status || 'hubspot_said_no').slice(0, 60) });
    return answer(200, { access_token: d.access_token, refresh_token: d.refresh_token || ask.refresh_token, expires_in: d.expires_in });
  }
};
