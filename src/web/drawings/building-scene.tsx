/**
 * The project in one picture: Asha has signal, Ravi does not, and both answers still meet.
 * The ground and the joined ribbon run past the picture's edges, so the page around it clips them.
 */
export function BuildingScene() {
  return (
    <svg
      className="scene"
      viewBox="0 0 760 700"
      role="img"
      aria-label="A building cut open. Asha checks a fire exit where there is signal, and Ravi works in a basement with none. A ribbon runs from each of them, and the two meet."
    >
      <g fill="#fff" opacity="0.8">
        <ellipse cx="610" cy="112" rx="96" ry="30" />
        <ellipse cx="672" cy="92" rx="62" ry="26" />
        <ellipse cx="60" cy="150" rx="78" ry="22" />
      </g>
      <Ground />
      <House />
      <Ribbons />
      <Person className="asha" transform="translate(262 392) scale(0.72)" />
      <Person className="ravi" transform="translate(300 540) scale(0.78)" />
      <Label x={650} y={300} text="Online" fill="#fff" />
      <Label x={392} y={568} text="No signal" fill="#ffdf1b" />
      <g fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round">
        <path d="M680 262q22-20 44 0M668 246q34-32 68 0" />
        <path d="M702 278h.1" strokeWidth="13" />
      </g>
    </svg>
  );
}

function Ground() {
  return (
    <>
      <path d="M0 474Q90 390 180 474H640Q760 410 900 474Z" fill="#6fb7a0" />
      <path d="M-2000 470H2760V496H-2000Z" fill="#3f8a73" />
      <path d="M-2000 490H2760V702H-2000Z" fill="#8b5a44" />
      <path
        d="M-2000 580Q-900 530 0 560Q400 580 800 562Q1400 540 2760 570V702H-2000Z"
        fill="#744735"
      />
    </>
  );
}

function House() {
  return (
    <>
      <path d="M130 120 390 40 650 120Z" fill="#e8562a" />
      <path d="M390 40 650 120H520Z" fill="#b93f1a" />
      <path d="M146 118H634V650H146Z" fill="#173f4f" />
      <Room x={160} y={134} width={220} height={158} fill="#ffe1a8" />
      <Room x={394} y={134} width={226} height={158} fill="#ffd0b8" />
      <Room x={160} y={306} width={220} height={166} fill="#ffe9c4" />
      <Room x={394} y={306} width={226} height={166} fill="#d5ecdf" />
      <Room x={160} y={494} width={460} height={142} fill="#3d5c69" />
      <Window x={182} y={158} />
      <Window x={300} y={158} />
      <Window x={420} y={158} />
      <Window x={540} y={158} />
      <Window x={534} y={330} />
      <path d="M424 458V406H496V458M424 430H496" stroke="#b77a4a" strokeWidth="9" fill="none" />
      <path d="M176 512H604M176 530H604" stroke="#6d8b96" strokeWidth="9" />
      <rect x="532" y="560" width="70" height="64" rx="8" fill="#6d8b96" />
      <circle cx="567" cy="592" r="18" fill="#274450" />
      <g transform="translate(296 318)">
        <rect width="58" height="22" x="6" rx="3" fill="#2c6b58" />
        <text x="35" y="16" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">
          EXIT
        </text>
        <rect y="28" width="70" height="112" rx="3" fill="#3f8a73" />
        <circle cx="58" cy="88" r="4" fill="#ffd64a" />
      </g>
    </>
  );
}

function Room(props: { x: number; y: number; width: number; height: number; fill: string }) {
  const { x, y, width, height } = props;
  return (
    <>
      <rect {...props} />
      <rect x={x} y={y + height - 14} width={width} height="14" fill="#173f4f" opacity="0.16" />
    </>
  );
}

function Window({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="58" height="70" rx="4" fill="#bfe6f2" />
      <path d="M0 70 44 0H58V14L18 70Z" fill="#fff" opacity="0.55" />
      <path d="M29 0V70" stroke="#fffaf0" strokeWidth="5" />
    </g>
  );
}

function Ribbons() {
  return (
    <g fill="none" strokeWidth="16">
      <path className="ribbon side-1" d="M236 416C170 416 120 430 100 500S84 606 40 606H-2000" />
      <path className="ribbon side-2" d="M282 566C200 566 170 622 100 622H-2000" />
      <circle cx="62" cy="614" r="34" fill="#fff" />
      <path d="M46 615l11 12 21-25" stroke="#0d2d3a" strokeWidth="7" strokeLinecap="round" />
    </g>
  );
}

function Person({ className, transform }: { className: string; transform: string }) {
  return (
    <g className={className} transform={transform}>
      <path
        d="M-17 58-19 108M9 58 13 108"
        stroke="#22303c"
        strokeWidth="15"
        strokeLinecap="round"
      />
      <path className="vest" d="M-26 8Q0-8 24 8L22 66Q0 72-25 66Z" />
      <path d="M-24 36H23" stroke="#fff" strokeWidth="7" opacity="0.85" />
      <path className="sleeve" d="M-10 16Q-30 32-20 34" />
      <circle cx="0" cy="-16" r="17" className="skin" />
      <path d="M17-16Q22 6 12 6L10-14Z" fill="#1d1412" />
      <path d="M22-19Q20-42 0-42T-21-19L-31-18Q-31-14-26-14H22Z" fill="#fff" />
      <g transform="rotate(-8 -30 24)">
        <rect
          x="-44"
          y="8"
          width="25"
          height="33"
          rx="3"
          fill="#fff"
          stroke="#22303c"
          strokeWidth="2.5"
        />
        <path d="M-38 18h12M-38 25h12" stroke="#22303c" strokeWidth="2.5" />
      </g>
      <circle cx="-19" cy="33" r="6.5" className="skin" />
    </g>
  );
}

function Label({ x, y, text, fill }: { x: number; y: number; text: string; fill: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="106" height="36" rx="8" fill={fill} />
      <text x="53" y="24" textAnchor="middle" fontSize="18" fontWeight="700" fill="#0d2d3a">
        {text}
      </text>
    </g>
  );
}
