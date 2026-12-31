// Company logos, tidied up for the board.
// HubSpot saves a picture for most companies, but some are a grey "no logo" building, some are blank, some won't load,
// and long ones sit in the middle of a big empty square. This reads each picture once, throws away the duds, trims the
// empty edges and keeps a small copy in this Chrome. No logo left? The board shows the company's first letter instead.

const NO_LOGO = new Set(['078d08556522e31b24b86cb80f047738ef09b06e6296a8d7db90f134dde7ebd9']); // HubSpot's grey building
const LOOK = 256, HIGH = 96, WIDEST = 2.6; // size it's checked at, size it's kept at, and the longest shape allowed

/** Fetch a logo HubSpot has saved. Gives { d, r } (the picture and its shape), { d: '' } for a dud, or null to try again later. */
export async function readLogo(url) {
  let blob;
  try {
    const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return res.status >= 500 || res.status === 429 ? null : { d: '' };
    blob = await res.blob();
  } catch { return null; } // offline
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
  return NO_LOGO.has(hash) ? { d: '' } : tidyLogo(blob);
}

/** Trim a picture and give it a background it shows up on. { d: '' } means there's nothing to see. */
export async function tidyLogo(blob) {
  const img = await open(blob);
  if (!img) return { d: '' };
  const iw = img.naturalWidth || LOOK, ih = img.naturalHeight || LOOK, k = Math.min(1, LOOK / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
  const px = sheet(w, h, c => c.drawImage(img, 0, 0, w, h)).getContext('2d').getImageData(0, 0, w, h).data;
  const at = (x, y) => px.subarray((y * w + x) * 4, (y * w + x) * 4 + 4);
  const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
  const clear = corners.every(c => c[3] < 24), white = corners.every(c => c[3] > 230 && c[0] > 244 && c[1] > 244 && c[2] > 244);
  // what counts as part of the logo: anything you'd see against the empty edges
  let x0 = w, y0 = h, x1 = -1, y1 = -1, seen = 0, pale = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = at(x, y), light = p[0] > 236 && p[1] > 236 && p[2] > 236;
    if (p[3] < 40 || (white && light)) continue;
    seen++; if (light) pale++;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (seen < w * h * 0.002) return { d: '' };
  const trim = clear || white;
  if (!trim) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1, full = !trim || seen > cw * ch * 0.93; // a solid badge fills its box: no margin needed
  const pad = full ? 0 : HIGH * 0.09, r = Math.min(WIDEST, Math.max(1, cw / ch)), W = Math.round(HIGH * r);
  const s = Math.min((W - pad * 2) / cw, (HIGH - pad * 2) / ch);
  const dark = clear && pale > seen * 0.9; // a white logo needs something dark behind it
  const out = sheet(W, HIGH, c => {
    c.fillStyle = dark ? '#1F1A2E' : '#fff'; c.fillRect(0, 0, W, HIGH);
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, x0 / w * iw, y0 / h * ih, cw / w * iw, ch / h * ih, (W - cw * s) / 2, (HIGH - ch * s) / 2, cw * s, ch * s);
  });
  return { d: out.toDataURL('image/png'), r: Math.round(r * 100) / 100 };
}

function sheet(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }));
  return c;
}
function open(blob) {
  return new Promise(done => {
    const u = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(u); done(img); };
    img.onerror = () => { URL.revokeObjectURL(u); done(null); };
    img.src = u;
  });
}
