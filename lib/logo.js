// The Harpoon badge: a cream coin with a violet rim, a cartoon whale inside,
// and a harpoon running diagonally behind it so only its two ends show.
// viewBox 0 0 120 120.

const VIOLET = '#6E3BD8';
const CREAM = '#FAF5EA';

export function whale() {
  return `<g transform="translate(20.8 21.4) scale(.62)">
    <path d="M18 70C18 51 34 42 53 42C70 42 81 50 87 61C91 56 93 50 92.5 44C88 42.5 83 40 80.5 35C86.5 33.5 91 35.5 94.5 39C97.5 35.5 102.5 33.5 108.5 34.5C106 39.5 101 43 96.5 44.5C97 55 93 65 87 71C81 81 67 87 52 87C33 87 18 81 18 70Z" fill="${VIOLET}"/>
    <path d="M21 75C26 83 38 87 52 87C66 87 78 82 84 74C70 80 38 82 21 75Z" fill="#EADFFF"/>
    <g stroke="${VIOLET}" stroke-width="1.6" stroke-linecap="round" opacity=".45" fill="none"><path d="M34 79.5C42 81.5 52 81.5 62 80.5"/><path d="M38 83.5C46 85 56 85 64 84"/></g>
    <path d="M52 77C55 85 61 90 68 89C64 85 61 81 59.5 76Z" fill="#4A22A8"/>
    <circle cx="37" cy="60" r="6.4" fill="#fff"/><circle cx="38.2" cy="61" r="3.8" fill="#1E1433"/><circle cx="39.8" cy="59.3" r="1.4" fill="#fff"/>
    <ellipse cx="30" cy="71" rx="4.2" ry="2.6" fill="#FF8FB8" opacity=".75"/>
    <path d="M21.5 68.5Q27 74 34 71" stroke="#1E1433" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
}

function harpoon(c) {
  return `<g transform="rotate(-45 60 60)">
    <path d="M5 60H103" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
    <path d="M8 56H15.5V64H8Z" fill="${c}"/>
    <path d="M119 60C114 52 107 45.5 97.5 39.5C101 45 104 50.5 106 56.5H99V63.5H106.5L104.5 68.5C110 66.5 115 63.5 119 60Z" fill="${c}" stroke="${c}" stroke-width="1.4" stroke-linejoin="round"/></g>
    <path d="M24.9 97.1C20.9 102.1 24.9 106.6 20.9 112.1" stroke="${c}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`;
}

/** Inner SVG markup. `onDark` lifts the violet so it reads on dark backgrounds. */
export function logoInner(onDark = false) {
  const c = onDark ? '#9A72F0' : VIOLET;
  return `<g class="hp-harpoon">${harpoon(c)}</g><g class="hp-coin"><circle cx="60" cy="60" r="36" fill="${CREAM}" stroke="${c}" stroke-width="5.5"/><g class="hp-whale">${whale()}</g></g>`;
}

export function logoSVG(onDark = false, attrs = '') {
  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" ${attrs}>${logoInner(onDark)}</svg>`;
}
