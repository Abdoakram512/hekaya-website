// Drawn stand-ins for the AI-generated stills. They are replaced automatically when the real
// files exist in /public/assets (see core/assets.ts). Flat, warm, simple shapes on a 1600×900 canvas.

const svg = (body: string, extra = '') =>
  `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" ${extra}>${body}</svg>`;

const kid = (x: number, y: number, skin: string, shirt: string, hair: string, s = 1) => `
  <g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-34" y="10" width="68" height="78" rx="26" fill="${shirt}"/>
    <circle cx="0" cy="-22" r="34" fill="${skin}"/>
    <path d="M-34 -26 Q0 -70 34 -26 Q22 -44 0 -46 Q-22 -44 -34 -26Z" fill="${hair}"/>
    <circle cx="-11" cy="-20" r="3.2" fill="#2b2230"/><circle cx="11" cy="-20" r="3.2" fill="#2b2230"/>
    <path d="M-8 -6 Q0 0 8 -6" stroke="#2b2230" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  </g>`;

const desk = (x: number, y: number, w = 220) => `
  <g transform="translate(${x} ${y})">
    <rect x="${-w / 2}" y="0" width="${w}" height="18" rx="4" fill="#b9874d"/>
    <rect x="${-w / 2 + 14}" y="18" width="10" height="88" fill="#8c6a3e"/>
    <rect x="${w / 2 - 24}" y="18" width="10" height="88" fill="#8c6a3e"/>
  </g>`;

export const classroomBg = svg(`
  <rect width="1600" height="900" fill="#fff1d6"/>
  <rect y="660" width="1600" height="240" fill="#e7cfa2"/>
  <g stroke="#d8bb88" stroke-width="3">${Array.from({ length: 9 }, (_, i) => `<line x1="${i * 200}" y1="660" x2="${i * 200 - 120}" y2="900"/>`).join('')}</g>
  <rect y="640" width="1600" height="22" fill="#d9b98a"/>
  <!-- board -->
  <rect x="470" y="120" width="660" height="330" rx="14" fill="#3f6b57" stroke="#8c6a3e" stroke-width="16"/>
  <text x="800" y="230" text-anchor="middle" font-family="Aref Ruqaa, serif" font-size="58" fill="#e8f3ec">الحصة الثالثة</text>
  <text x="800" y="320" text-anchor="middle" font-family="IBM Plex Sans Arabic, sans-serif" font-size="40" fill="#cfe5d8">نرسم حيوان من المكعبات</text>
  <!-- visual schedule -->
  <g transform="translate(1210 150)">
    <rect width="240" height="300" rx="16" fill="#fff" stroke="#e0c99a" stroke-width="6"/>
    <text x="120" y="48" text-anchor="middle" font-family="IBM Plex Sans Arabic, sans-serif" font-size="26" fill="#6b4f2a">جدول اليوم</text>
    <rect x="30" y="74" width="180" height="56" rx="10" fill="#fde7b5"/><circle cx="66" cy="102" r="16" fill="#e0403a"/>
    <rect x="30" y="144" width="180" height="56" rx="10" fill="#d9ecff"/><rect x="52" y="160" width="28" height="28" rx="4" fill="#4f7fd1"/>
    <rect x="30" y="214" width="180" height="56" rx="10" fill="#e1f5ee"/><circle cx="66" cy="242" r="16" fill="#1d9e75"/>
  </g>
  <!-- window -->
  <g transform="translate(120 150)">
    <rect width="260" height="280" rx="10" fill="#cfe8f3" stroke="#8c6a3e" stroke-width="12"/>
    <line x1="130" y1="0" x2="130" y2="280" stroke="#8c6a3e" stroke-width="8"/>
    <circle cx="200" cy="70" r="30" fill="#f6d98b"/>
  </g>
  <!-- emergency light -->
  <g id="alarm-light" transform="translate(800 70)">
    <rect x="-34" y="-14" width="68" height="20" rx="4" fill="#9a9590"/>
    <path d="M-28 6 h56 v18 a28 28 0 0 1 -56 0z" fill="#d9d4cc"/>
  </g>
  <!-- exit -->
  <g transform="translate(60 470)">
    <rect width="180" height="190" fill="#c58b55"/><circle cx="150" cy="100" r="8" fill="#6b4f2a"/>
    <rect x="20" y="-60" width="140" height="44" rx="6" fill="#1d9e75"/>
    <text x="90" y="-29" text-anchor="middle" font-family="IBM Plex Sans Arabic, sans-serif" font-size="26" fill="#fff">خروج</text>
  </g>
  <!-- wall clock -->
  <g transform="translate(1500 90)"><circle r="40" fill="#fff" stroke="#6b4f2a" stroke-width="6"/><line x1="0" y1="0" x2="0" y2="-24" stroke="#2b2230" stroke-width="4"/><line x1="0" y1="0" x2="20" y2="8" stroke="#2b2230" stroke-width="4"/></g>
`);

export const kidsLayer = svg(`
  <g id="kids">
    ${kid(560, 520, '#e8b48c', '#d97aa6', '#3b2a1e')}${desk(560, 590, 200)}
    ${kid(820, 500, '#c99470', '#7bbf8e', '#1e1611', 0.95)}${desk(820, 570, 200)}
    ${kid(1080, 520, '#f0c39e', '#4f7fd1', '#5a3a1c')}${desk(1080, 590, 200)}
    ${kid(330, 540, '#b07d5b', '#f2b544', '#1e1611', 1.05)}${desk(330, 612, 200)}
  </g>
`);

export const mariamLayer = svg(`
  <g id="mariam" transform="translate(1180 640)">
    ${desk(0, 120, 360)}
    <!-- block cat -->
    <g transform="translate(-130 30)">
      <rect x="0" y="40" width="44" height="44" fill="#f2b544"/><rect x="44" y="40" width="44" height="44" fill="#f2b544"/>
      <rect x="22" y="-4" width="44" height="44" fill="#e0403a"/>
      <path d="M24 -4 l10 -22 l10 22z M46 -4 l10 -22 l10 22z" fill="#e0403a"/>
      <rect x="88" y="62" width="30" height="16" fill="#4f7fd1"/>
    </g>
    <!-- Mariam -->
    <rect x="40" y="10" width="96" height="112" rx="34" fill="#7f77dd"/>
    <circle cx="88" cy="-36" r="48" fill="#e8b48c"/>
    <path d="M40 -40 Q88 -110 136 -40 Q130 -70 88 -76 Q46 -70 40 -40Z" fill="#2d1e14"/>
    <path d="M132 -44 q34 10 22 70" stroke="#2d1e14" stroke-width="18" fill="none" stroke-linecap="round"/>
    <circle cx="74" cy="-32" r="4" fill="#2b2230"/><circle cx="100" cy="-32" r="4" fill="#2b2230"/>
    <path d="M78 -14 Q88 -8 98 -14" stroke="#2b2230" stroke-width="3" fill="none" stroke-linecap="round"/>
    <rect x="-6" y="60" width="60" height="22" rx="11" fill="#e8b48c"/>
  </g>
`);

export const nurseScene = svg(`
  <rect width="1600" height="900" fill="#eaf2f4"/>
  <rect y="650" width="1600" height="250" fill="#cdd9dc"/>
  <g transform="translate(980 150)"><rect width="280" height="500" fill="#9fc7e8"/><rect x="40" y="-60" width="200" height="44" rx="8" fill="#fff"/><text x="140" y="-30" text-anchor="middle" font-family="IBM Plex Sans Arabic" font-size="26" fill="#185fa5">غرفة الكشف</text></g>
  ${kid(1120, 470, '#e8b48c', '#fff', '#3b2a1e', 1.6)}
  <g transform="translate(1250 190)"><g id="bubble"><path d="M0 0 h260 a30 30 0 0 1 30 30 v90 a30 30 0 0 1 -30 30 h-200 l-40 40 v-40 h-20 a30 30 0 0 1 -30 -30 v-90 a30 30 0 0 1 30 -30z" fill="#fff" stroke="#b5c6cc" stroke-width="4"/></g></g>
  ${Array.from({ length: 5 }, (_, i) => `<rect x="${120 + i * 150}" y="560" width="120" height="90" rx="12" fill="#4f7fd1" opacity="0.85"/>`).join('')}
  ${kid(420, 520, '#c99470', '#f2b544', '#1e1611', 1.1)}
  <rect x="370" y="560" width="100" height="70" rx="6" fill="#fff4df"/>
`);

export const bellScene = svg(`
  <rect width="1600" height="900" fill="#fff1d6"/>
  <rect y="660" width="1600" height="240" fill="#e7cfa2"/>
  <g transform="translate(800 220)"><g id="bell">
    <rect x="-12" y="-80" width="24" height="40" fill="#8c6a3e"/>
    <path d="M-110 70 Q-110 -50 0 -50 Q110 -50 110 70 L130 100 H-130Z" fill="#f2b544" stroke="#ba7517" stroke-width="6"/>
    <circle cy="112" r="22" fill="#ba7517"/>
  </g></g>
  ${kid(800, 560, '#b07d5b', '#4f7fd1', '#1e1611', 1.4)}${desk(800, 650, 420)}
  <rect x="690" y="616" width="150" height="34" rx="4" fill="#fff"/><rect x="706" y="624" width="80" height="18" rx="9" fill="#e0403a"/>
`);

export const doorScene = svg(`
  <rect width="1600" height="900" fill="#f6e7d6"/>
  <rect y="680" width="1600" height="220" fill="#d9b98a"/>
  <g id="door" transform="translate(1000 160)"><rect width="300" height="520" rx="10" fill="#a0673a"/><rect x="30" y="40" width="240" height="200" rx="8" fill="#b8794a"/><rect x="30" y="280" width="240" height="200" rx="8" fill="#b8794a"/><circle cx="260" cy="270" r="14" fill="#f2b544"/></g>
  <rect x="200" y="700" width="520" height="80" rx="40" fill="#d97aa6" opacity="0.5"/>
  ${kid(420, 640, '#e8b48c', '#7bbf8e', '#3b2a1e', 1.3)}
  <g transform="translate(520 690)"><rect width="40" height="40" fill="#4f7fd1"/><rect x="44" width="40" height="40" fill="#f2b544"/><rect x="22" y="-40" width="40" height="40" fill="#e0403a"/></g>
`);

/** Scene 06: Nour wants mum to see her drawing. #nour moves, #mum-back / #mum-front swap. */
export const nourKitchen = svg(`
  <rect width="1600" height="900" fill="#fdf0dc"/>
  <rect y="640" width="1600" height="260" fill="#e8d2b0"/>
  <g fill="#f1e2c8">${Array.from({ length: 8 }, (_, i) => `<rect x="${i * 200}" y="640" width="196" height="260"/>`).join('')}</g>
  <rect x="860" y="420" width="700" height="220" fill="#c58b55"/>
  <rect x="840" y="400" width="740" height="30" rx="6" fill="#e9e4dc"/>
  <rect x="900" y="150" width="300" height="200" rx="10" fill="#cfe8f3" stroke="#a0673a" stroke-width="12"/>
  <g transform="translate(1320 360)"><circle r="34" fill="#9a9590"/><rect x="-10" y="-70" width="20" height="50" fill="#9a9590"/></g>
  <g id="mum-back" transform="translate(1180 300)">
    <rect x="-70" y="40" width="140" height="300" rx="50" fill="#d97aa6"/>
    <circle cx="0" cy="0" r="58" fill="#2d1e14"/>
  </g>
  <g id="mum-front" transform="translate(1180 300)" opacity="0">
    <rect x="-70" y="40" width="140" height="300" rx="50" fill="#d97aa6"/>
    <circle cx="0" cy="0" r="58" fill="#e8b48c"/>
    <path d="M-58 -6 Q0 -80 58 -6 Q44 -40 0 -44 Q-44 -40 -58 -6Z" fill="#2d1e14"/>
    <circle cx="-18" cy="0" r="5" fill="#2b2230"/><circle cx="18" cy="0" r="5" fill="#2b2230"/>
    <path d="M-16 20 Q0 34 16 20" stroke="#2b2230" stroke-width="4" fill="none" stroke-linecap="round"/>
  </g>
  <g id="nour" transform="translate(420 520)">
    <rect x="-46" y="10" width="92" height="120" rx="34" fill="#f2b544"/>
    <circle cx="0" cy="-34" r="46" fill="#f0c39e"/>
    <path d="M-46 -38 Q0 -100 46 -38 Q34 -66 0 -70 Q-34 -66 -46 -38Z" fill="#5a3a1c"/>
    <circle cx="-14" cy="-30" r="4" fill="#2b2230"/><circle cx="14" cy="-30" r="4" fill="#2b2230"/>
    <path d="M-10 -12 Q0 -4 10 -12" stroke="#2b2230" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g transform="translate(40 20) rotate(-8)">
      <rect width="120" height="90" rx="4" fill="#fff" stroke="#e0c99a" stroke-width="3"/>
      <path d="M20 70 L45 40 L70 70Z" fill="#e0403a"/><rect x="28" y="56" width="34" height="14" fill="#4f7fd1"/>
      <circle cx="96" cy="22" r="12" fill="#f2b544"/>
    </g>
  </g>
  <g id="cat" transform="translate(250 640)"><ellipse cx="0" cy="-20" rx="44" ry="26" fill="#f7a65b"/><circle cx="40" cy="-46" r="22" fill="#f7a65b"/><path d="M28 -64 l6 -18 l10 16z M48 -66 l10 -16 l4 18z" fill="#f7a65b"/></g>
`);

const cardSvg = (inner: string) =>
  `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="200" rx="20" fill="#fff4df"/>${inner}</svg>`;
export const cardWave = cardSvg(
  `<circle cx="70" cy="70" r="22" fill="#f0c39e"/><rect x="50" y="94" width="40" height="60" rx="16" fill="#f2b544"/><circle cx="140" cy="80" r="24" fill="#e8b48c"/><rect x="118" y="106" width="44" height="64" rx="18" fill="#d97aa6"/><path d="M96 70 q10 -16 0 -32 M106 76 q18 -22 0 -46" stroke="#ba7517" stroke-width="5" fill="none" stroke-linecap="round"/>`,
);
export const cardCall = cardSvg(
  `<circle cx="100" cy="80" r="30" fill="#f0c39e"/><ellipse cx="100" cy="92" rx="10" ry="8" fill="#2b2230"/><path d="M140 70 q14 12 0 24 M152 60 q24 22 0 44 M60 70 q-14 12 0 24 M48 60 q-24 22 0 44" stroke="#4f7fd1" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="74" y="114" width="52" height="56" rx="18" fill="#f2b544"/>`,
);
export const cardRepeat = cardSvg(
  `<path d="M60 90 a40 40 0 0 1 72 -24" stroke="#7f77dd" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M126 50 l12 18 l-22 4z" fill="#7f77dd"/><path d="M140 110 a40 40 0 0 1 -72 24" stroke="#7f77dd" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M74 150 l-12 -18 l22 -4z" fill="#7f77dd"/>`,
);

/** Scene 07: the assembly point in the school yard. */
export const assemblyYard = svg(`
  <rect width="1600" height="900" fill="#cfe8f3"/>
  <circle cx="1350" cy="160" r="70" fill="#f6d98b"/>
  <rect y="560" width="1600" height="340" fill="#9fc48a"/>
  <rect x="0" y="380" width="1600" height="180" fill="#f1d9b0"/>
  ${Array.from({ length: 9 }, (_, i) => `<rect x="${60 + i * 175}" y="420" width="90" height="100" rx="6" fill="#cfe8f3" stroke="#c58b55" stroke-width="8"/>`).join('')}
  <g transform="translate(1000 470)"><rect x="-6" width="12" height="160" fill="#5f5e5a"/><rect x="-110" y="-80" width="220" height="80" rx="10" fill="#1d9e75"/><text x="0" y="-28" text-anchor="middle" font-family="IBM Plex Sans Arabic" font-size="34" fill="#fff">نقطة التجمع</text></g>
  ${[0, 1, 2, 3, 4].map((i) => kid(620 + i * 130, 690, ['#e8b48c', '#c99470', '#f0c39e', '#b07d5b', '#e8b48c'][i], ['#d97aa6', '#7bbf8e', '#4f7fd1', '#f2b544', '#7f77dd'][i], '#2d1e14', 1.1)).join('')}
  <g transform="translate(1340 610)">
    <rect x="-50" y="20" width="100" height="190" rx="38" fill="#3f6b57"/>
    <circle cx="0" cy="-20" r="44" fill="#e8b48c"/>
    <path d="M-44 -24 Q0 -90 44 -24 Q34 -56 0 -60 Q-34 -56 -44 -24Z" fill="#1e1611"/>
    <path d="M-14 -4 Q0 6 14 -4" stroke="#2b2230" stroke-width="3" fill="none" stroke-linecap="round"/>
  </g>
`);
