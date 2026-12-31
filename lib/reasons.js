// Why deals were won and lost. HubSpot has a field for each (Closed Won Reason, Closed Lost Reason): when it's filled in,
// Harpoon uses that. When it isn't, the deal's owner is asked, and the answer is kept in this Chrome (storage key 'reasons').

export const REASONS = {
  lost: ['Price', 'Timing', 'Chose someone else', 'No decision', 'Missing something', 'Went quiet', 'Other'],
  won: ['Right fit', 'Price', 'Relationship', 'Timing', 'Quick to act', 'Recommended', 'Other']
};

// HubSpot's fields are free text, so these words sort them into the same groups. The first match wins.
const WORDS = {
  lost: [['Chose someone else', /competitor|another (supplier|vendor|tool|company|provider)|someone else|went with|chose|switched to|in.?house/i], ['Price', /pric|budget|cost|expens|cheap|afford|money|discount/i],
    ['Timing', /timing|too (early|soon|late)|next (year|quarter)|not now|bad time|postpone|on hold|delay/i], ['No decision', /no decision|undecided|status quo|do nothing|cancel|no longer|priorit/i],
    ['Missing something', /missing|feature|integrat|functional|didn.?t (do|have|support)|lack|not a fit|poor fit/i], ['Went quiet', /quiet|ghost|unrespons|no (reply|response|answer)|stopped (replying|responding)|lost (touch|contact)/i]],
  won: [['Recommended', /refer|recommend|word of mouth|introduc/i], ['Relationship', /relationship|trust|rapport|knew|champion/i], ['Price', /pric|budget|cost|value for|cheap|discount/i],
    ['Quick to act', /quick|fast|speed|respons/i], ['Timing', /timing|right time|renewal|deadline|urgent/i], ['Right fit', /fit|feature|product|integrat|need|solution|demo/i]]
};

export function groupOf(text, won) {
  const kind = won ? 'won' : 'lost', exact = REASONS[kind].find(r => String(text).trim().toLowerCase().startsWith(r.toLowerCase())); // "Price. They went cheaper"
  return exact || (WORDS[kind].find(([, re]) => re.test(text)) || ['Other'])[0];
}

/** What's known about why: { group, text, by, from } or null. HubSpot's own field wins, because the whole team can see it. */
export function reasonFor(deal, saved = {}) {
  const hs = String(deal.reason || '').trim();
  if (hs) { const group = groupOf(hs, deal.won); return { group, text: hs.toLowerCase().startsWith(group.toLowerCase()) ? hs.slice(group.length).replace(/^[\s.,:;–-]+/, '') : hs, by: '', from: 'hubspot' }; }
  const r = saved[deal.id];
  // a lost deal that's later won needs a new reason
  return r && r.group && !!r.won === !!deal.won ? { group: r.group, text: r.text || '', by: r.by || '', from: 'harpoon' } : null;
}

/** What people have added to the reason since: [{ text, by, at, won }], oldest first. */
export const notesFor = (deal, notes = {}) => (notes[deal.id] || []).filter(n => !!n.won === !!deal.won);

/** Every closed deal on the board's whales, newest first, each with its whale and its reason. */
export const closedDeals = (accounts, saved, notes = {}) => accounts.flatMap((a, i) => (a.closed || []).map(d => ({ ...d, a, rank: i + 1, owner: d.owner || a.owner || null, why: reasonFor(d, saved), notes: notesFor(d, notes) })))
  .sort((x, y) => (y.date || 0) - (x.date || 0));

/** The groups, biggest first: [{ group, n, amount }]. Deals with no reason yet are left out. */
export function tally(deals) {
  const by = {};
  deals.forEach(d => { if (!d.why) return; const g = by[d.why.group] ||= { group: d.why.group, n: 0, amount: 0 }; g.n++; g.amount += d.amount || 0; });
  return Object.values(by).sort((x, y) => y.n - x.n || y.amount - x.amount);
}

/** Deals still waiting for a reason. Only recent ones: nobody wants to be asked about last year. */
export const ASK_DAYS = 30;
export const unanswered = (deals, now = Date.now()) => deals.filter(d => !d.why && d.date && now - d.date < ASK_DAYS * 86400000);

/** "Price. They went with a cheaper tool." */
export const reasonText = why => !why ? '' : why.text ? (why.group === 'Other' ? why.text : `${why.group}. ${why.text}`) : why.group;

/** The reason and everything added to it, to paste into HubSpot. */
export const fullReason = d => [reasonText(d.why), ...(d.notes || []).map(n => (n.by ? `${n.by}: ` : '') + n.text)].filter(Boolean).join('\n');
