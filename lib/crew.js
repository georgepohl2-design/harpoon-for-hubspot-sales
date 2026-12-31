// The crew: small pirate faces for the people on your board.
// Ranks are worked out from job titles, never picked by hand. The rank decides the outfit. No title, no rank: just their initials.

/** Ranks by seniority, most senior first. The job titles are only a guide. */
export const RANKS = [
  { id: 'captain', name: 'Captain', who: 'CEO, CRO, head of sales' },
  { id: 'mate', name: 'First Mate', who: 'VP, director' },
  { id: 'navigator', name: 'Navigator', who: 'manager, team lead' },
  { id: 'crew', name: 'Crewmate', who: 'account exec' },
  { id: 'lookout', name: 'Lookout', who: 'SDR, BDR' }
];
export const FACES = 6; // to choose from in each rank

/** The made-up people on the demo board: their job titles and faces. */
export const DEMO_TITLES = { 'Priya N.': 'Head of Sales', 'Tom B.': 'VP Sales', 'Jess R.': 'Account Executive', 'Sam K.': 'SDR' };
export const DEMO_FACES = { 'Priya N.': 2, 'Tom B.': 0, 'Jess R.': 1, 'Sam K.': 0 };

/** A rank from a job title, by seniority. '' if there's no title, or it says nothing about seniority. */
export function rankFromTitle(title) {
  const t = ' ' + String(title || '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  const has = (...w) => w.some(x => t.includes(` ${x} `));
  if (!t.trim()) return '';
  if (has('assistant to', 'executive assistant', 'personal assistant', 'ea', 'pa', 'chief of staff')) return 'crew';
  if (has('vice president', 'vp', 'svp', 'evp', 'avp')) return 'mate';
  if (has('ceo', 'cro', 'cmo', 'coo', 'cfo', 'cto', 'cco', 'chief', 'founder', 'cofounder', 'president', 'managing director', 'md', 'managing partner', 'business owner', 'company owner')) return 'captain';
  if (has('head of sales', 'head of revenue', 'head of commercial', 'head of growth', 'sales leader')) return has('assistant', 'deputy') ? 'mate' : 'captain';
  if (has('director', 'head')) return 'mate';
  if (has('team lead', 'team leader', 'supervisor', 'principal')) return 'navigator';
  // these say "manager" but look after accounts, not people
  if (has('account manager', 'accounts manager', 'success manager', 'relationship manager', 'partnerships manager', 'partnership manager', 'partner manager', 'development manager', 'territory manager')) return has('sales development manager') ? 'navigator' : 'crew';
  if (has('manager', 'mgr')) return 'navigator';
  if (has('sdr', 'bdr', 'sales development', 'business development representative', 'business development rep', 'lead generation', 'intern', 'trainee', 'graduate', 'apprentice', 'junior', 'assistant', 'coordinator')) return 'lookout';
  if (has('lead')) return 'navigator';
  if (has('executive', 'exec', 'ae', 'representative', 'rep', 'sales', 'marketing', 'marketer', 'specialist', 'consultant', 'associate', 'account', 'accounts', 'growth')) return 'crew';
  return '';
}

/** The initials shown for anyone without a job title: "Priya N." is PN. */
export function initials(name) {
  const w = String(name || '').replace(/@.*/, '').split(/[\s.]+/).filter(Boolean), two = w.length > 1 ? w[0][0] + w[w.length - 1][0] : (w[0] || '?').slice(0, 2);
  const t = two.toUpperCase().replace(/[<>&"']/g, '');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#E6DBFA"/><text x="50" y="52" text-anchor="middle" dominant-baseline="central" font-family="Inter, sans-serif" font-weight="700" font-size="40" fill="#5A2BC2">${t}</text></svg>`;
}

/**
 * Gives everyone in a rank a face, as different from each other as the set allows. people = [{ name, rank }].
 * It's a lucky dip: a name can't tell you what someone looks like, so the title picks the outfit and anyone can swap the face.
 */
export function dealFaces(people) {
  const out = {}, used = {};
  [...people].sort((a, b) => a.name < b.name ? -1 : 1).forEach(({ name, rank }) => {
    if (!rank) return;
    const taken = used[rank] ||= new Set(); if (taken.size >= FACES) taken.clear();
    let n = [...name].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7) % FACES;
    while (taken.has(n)) n = (n + 1) % FACES;
    taken.add(n); out[name] = n;
  });
  return out;
}

const PL='#3D2A63',NV='#2B3A55',LT='#85552F',LD='#5F3A1F',SA='#F4E7CD',SD='#DCC79F',MU='#D99A2B',BR='#B8432F',BD='#8E3022',TE='#3C6E6A',K='#241A2E';
const S=['#F6D2B3','#E9B992','#D9A074','#C08258','#9C6541','#91603F','#7C5139'];
const side=c=>`<path d="M53 106C48 72 58 60 70 60L70 78Q64 86 63 106ZM147 106C152 72 142 60 130 60L130 78Q136 86 137 106Z" fill="${c}"/>`;
const HAIR={none:()=>['',''],short:c=>['',side(c)],
 long:c=>[`<path d="M52 76C42 118 46 148 38 170H162C154 148 158 118 148 76Z" fill="${c}"/>`,side(c)],
 bob:c=>[`<path d="M52 74C36 94 40 132 50 144H150C160 132 164 94 148 74Z" fill="${c}"/>`,side(c)],
 curly:c=>[[[46,92],[42,114],[48,136],[154,92],[158,114],[152,136]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="17" fill="${c}"/>`).join(''),side(c)],
 braid:c=>['',side(c)+[116,134,152].map((y,i)=>`<circle cx="${150+i*2}" cy="${y}" r="${11-i}" fill="${c}"/>`).join('')+`<rect x="147" y="159" width="14" height="6" rx="3" fill="${MU}"/>`]};
const BEARD={full:c=>`<path d="M55 104C55 156 78 176 100 176S145 156 145 104Q136 120 118 118Q100 112 82 118Q64 120 55 104Z" fill="${c}"/>`,
 short:c=>`<path d="M55 104C55 142 76 153 100 153S145 142 145 104Q136 122 118 119Q100 115 82 119Q64 122 55 104Z" fill="${c}"/>`,
 tash:c=>`<path d="M68 126Q82 108 100 118Q118 108 132 126Q116 130 100 124Q84 130 68 126Z" fill="${c}"/>`,
 goatee:c=>`<path d="M86 143Q100 147 114 143Q114 162 100 168Q86 162 86 143Z" fill="${c}"/>`};
const smile=c=>`<path d="M85 127Q100 141 115 127" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
const torso=(c,x='')=>`<path d="M18 204C18 166 50 152 100 152S182 166 182 204Z" fill="${c}"/>${x}`;
const open=(w=26)=>`<path d="M${100-w} 148L100 202L${100+w} 148Z" fill="${SA}"/>`;
const scarf=(c,d)=>`<path d="M52 80C46 36 74 30 100 30S154 36 148 80Q100 58 52 80Z" fill="${c}"/><path d="M144 72Q168 66 172 80Q158 90 144 82ZM146 80Q164 92 160 108Q148 102 142 86Z" fill="${d}"/>`;
const KIT={
 captain:{bg:'#E4DAF3',body:torso(PL,open(28)+`<circle cx="62" cy="184" r="5" fill="${MU}"/><circle cx="138" cy="184" r="5" fill="${MU}"/>`),
  hat:`<path d="M54 80Q100 58 146 80L146 48H54Z" fill="${BR}"/><path d="M16 74Q34 18 100 14Q166 18 184 74Q142 52 100 52T16 74Z" fill="${PL}"/><path d="M18 73Q58 52 100 52T182 73" stroke="${MU}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M100 47C98 41 97 38 92 36C85 33 81 28 80 22C89 22 97 25 100 31C103 25 111 22 120 22C119 28 115 33 108 36C103 38 102 41 100 47Z" fill="${SA}"/>`},
 mate:{bg:'#F3E3C3',body:torso(NV,open(22)),
  hat:`<path d="M60 62C58 30 80 24 100 24S142 30 140 62Z" fill="${NV}"/><path d="M20 58Q52 36 80 48Q94 54 100 68Q106 54 120 48Q148 36 180 58Q152 62 142 80Q100 62 58 80Q48 62 20 58Z" fill="${NV}"/><path d="M22 58Q53 38 80 49Q94 55 100 68Q106 55 120 49Q147 38 178 58" stroke="${SA}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`},
 crew:{bg:'#DCE7D8',body:`<clipPath id="IDt"><path d="M18 204C18 166 50 152 100 152S182 166 182 204Z"/></clipPath>`+torso(SA,`<g clip-path="url(#IDt)">${[172,191].map(y=>`<path d="M10 ${y+8}Q100 ${y-12} 190 ${y+8}" stroke="${BR}" stroke-width="9" fill="none"/>`).join('')}</g>`),hat:scarf(BR,BD),ring:1},
 navigator:{bg:'#F2DACB',body:torso(SA,`<path d="M74 150L88 204H18C18 172 40 156 74 150ZM126 150L112 204H182C182 172 160 156 126 150Z" fill="${TE}"/><path d="M80 152L100 176L120 152" stroke="${LD}" stroke-width="3.500" fill="none"/>`)+`<circle cx="100" cy="182" r="13" fill="${MU}"/><circle cx="100" cy="182" r="8.500" fill="${SA}"/><path d="M100 175L103.500 182L100 189L96.500 182Z" fill="${BR}"/>`,
  hat:`<path d="M62 64C60 30 80 24 100 24S140 30 138 64Z" fill="${LT}"/><path d="M61 63Q100 50 139 60V52Q100 41 61 54Z" fill="${LD}"/><path d="M8 88Q24 62 60 59Q100 49 138 56Q160 48 166 24Q184 48 168 70Q156 84 140 80Q100 66 58 82Q32 100 8 88Z" fill="${LT}"/><path d="M58 82Q100 66 140 80Q156 84 168 70Q150 76 138 72Q100 58 58 74Q34 84 8 88Q32 100 58 82Z" fill="${LD}"/><path d="M70 56Q58 16 20 16Q18 48 66 62Z" fill="${SA}"/><path d="M64 54Q48 32 32 26" stroke="${SD}" stroke-width="4" fill="none" stroke-linecap="round"/>`},
 lookout:{bg:'#D5E4EA',body:torso(SA,`<path d="M72 150L86 204H18C18 172 40 156 72 150ZM128 150L114 204H182C182 172 160 156 128 150Z" fill="${LT}"/><path d="M80 150L100 188L120 150Z" fill="SKIN"/>`),band:1,ring:1}
};
const BK='#2A1D1A',BN='#6A4427',SN='#B07C3E',GI='#C4642A',BLD='#DDB565',GY='#BDB9B4';
const V={
 captain:[{s:1,h:'short',c:GY,b:'full'},{s:4,h:'long',c:BK},{s:2,h:'long',c:BN,f:1},{s:2,h:'short',c:BN,b:'full',patch:1},{s:0,h:'short',c:SN,b:'tash'},{s:6,h:'curly',c:BK,f:1}],
 mate:[{s:0,h:'short',c:GI,b:'short'},{s:1,h:'long',c:BLD,f:1},{s:3,h:'short',c:BK,b:'tash'},{s:5,h:'curly',c:BK,f:1,patch:1},{s:5,h:'short',c:BK,b:'goatee'},{s:2,h:'bob',c:BK,f:1}],
 crew:[{s:2,h:'short',c:BN,b:'short'},{s:4,h:'curly',c:BK,f:1},{s:0,h:'none',c:BLD,b:'tash',patch:1},{s:0,h:'braid',c:GI,f:1},{s:6,h:'none',c:BK,b:'goatee'},{s:2,h:'long',c:BK,f:1}],
 navigator:[{s:3,h:'curly',c:BK},{s:6,h:'braid',c:BK,f:1},{s:1,h:'short',c:SN},{s:1,h:'long',c:GI,f:1},{s:5,h:'short',c:BK,b:'short'},{s:3,h:'bob',c:BK,f:1}],
 lookout:[{s:1,h:'short',c:SN},{s:3,h:'braid',c:BK,f:1},{s:5,h:'short',c:BK,patch:1},{s:0,h:'long',c:BLD,f:1},{s:2,h:'short',c:BK,b:'short'},{s:6,h:'curly',c:BK,f:1}]
};
const HEADBAND = `<path d="M52 84Q100 60 148 84L147 68Q100 44 53 68Z" fill="${TE}"/><path d="M145 74Q168 66 174 80Q160 90 146 84ZM147 82Q166 94 163 110Q150 104 143 88Z" fill="#2C5552"/>`;
let uid = 0;
function draw(role,n){
  const v=V[role][n%6],k=KIT[role],sk=S[v.s],[hb,hf]=HAIR[v.h](v.c),id='p'+(++uid),dark=v.b&&v.b!=='tash'&&v.b!=='goatee'&&v.c!==GY;
  const band=k.band?`<path d="M52 90C44 44 74 34 100 34S156 44 148 90Q138 68 100 66T52 90Z" fill="${v.c}"/>${HEADBAND}`:'';
  const head=v.f?'M57 98C57 70 74 58 100 58S143 70 143 98C143 130 124 151 100 151S57 130 57 98Z':'M55 98C55 68 73 58 100 58S145 68 145 98V116C145 140 126 152 100 152S55 140 55 116Z';
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="100" cy="100" r="96"/></clipPath></defs><g clip-path="url(#${id})"><rect width="200" height="200" fill="${k.bg}"/>${hb}${k.body.replaceAll('IDt',id+'t').replace('SKIN',sk)}<rect x="86" y="136" width="28" height="26" rx="13" fill="${sk}"/><g transform="translate(0 4)"><circle cx="55" cy="108" r="9" fill="${sk}"/><circle cx="145" cy="108" r="9" fill="${sk}"/><path d="${head}" fill="${sk}"/>${v.b?BEARD[v.b](v.c):''}<circle cx="82" cy="104" r="5.500" fill="${K}"/>${v.patch?`<path d="M54 86L146 112" stroke="${K}" stroke-width="4"/><path d="M106 95H131Q131 116 118 117Q106 115 106 95Z" fill="${K}"/>`:`<circle cx="118" cy="104" r="5.500" fill="${K}"/>`}<g transform="translate(0 ${v.b==='tash'?5:v.b==='full'?5:0})">${smile(dark?SA:K)}</g>${hf}${k.hat||band}${k.ring?`<circle cx="54" cy="121" r="5.500" fill="none" stroke="${MU}" stroke-width="4"/>`:''}</g></g></svg>`;
}

export const rankOf = id => RANKS.find(r => r.id === id) || null;
/** A face as SVG. n is 0 to 5. */
export const portrait = (rank, n) => !rankOf(rank) ? '' : draw(rank, Math.abs(Math.trunc(n)) % FACES || 0);
