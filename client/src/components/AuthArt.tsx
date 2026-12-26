// Original city-at-dusk artwork; the wave on the right edge blends into the form panel.
const TOWERS: [x: number, y: number, width: number, fill: string][] = [
  [20, 330, 50, "#384358"], [90, 270, 44, "#384358"], [160, 310, 56, "#384358"], [250, 250, 48, "#384358"], [320, 300, 60, "#384358"],
  [0, 410, 62, "#242F49"], [66, 370, 52, "#242F49"], [132, 430, 70, "#242F49"], [214, 350, 54, "#242F49"], [284, 400, 80, "#242F49"],
];

export function AuthArt() {
  return (
    <div className="relative hidden md:block">
      <svg viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#541A2E" />
            <stop offset="0.4" stopColor="#B51A2B" />
            <stop offset="0.75" stopColor="#FFA586" />
          </linearGradient>
        </defs>
        <rect width="400" height="600" fill="url(#dusk)" />
        <circle cx="190" cy="300" r="62" fill="#FFD2BF" />
        {TOWERS.map(([x, y, width, fill]) => <rect key={`${x}-${y}`} x={x} y={y} width={width} height={600 - y} rx="3" fill={fill} />)}
        <path d="M0 500 Q110 455 220 500 T400 485 V600 H0Z" fill="#161E2F" />
        <path d="M30 560 L110 525 L170 540 L280 470" fill="none" stroke="#FFA586" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M255 470 L282 469 L275 495" fill="none" stroke="#FFA586" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="190" y="150" textAnchor="middle" fill="#fff" fontSize="30" fontWeight="700" letterSpacing="10">WELCOME</text>
        <text x="190" y="180" textAnchor="middle" fill="#FFE4D9" fontSize="15">Your next role starts here</text>
      </svg>
      <svg viewBox="0 0 100 600" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-y-0 -right-px h-full w-24">
        <path d="M100 0 H75 C10 110 20 210 55 300 C95 410 70 510 5 600 H100Z" fill="#242F49" />
      </svg>
    </div>
  );
}
