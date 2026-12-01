/**
 * The camper from the side, nose to the right: rose body, cream top, a loaded
 * roof rack and headlights on. Wheels (`.rt-spin`) and the body (`.rt-body`)
 * are separate groups so the road trip can spin the one and bob the other.
 */
export default function VanSide() {
  return (
    <svg viewBox="0 0 200 118" aria-hidden="true">
      <g className="rt-body">
        {/* roof rack and luggage */}
        <path d="M34 15h112" stroke="#2b2420" strokeWidth="2.4" />
        <path
          d="M40 15v4M80 15v4M120 15v4M142 15v4"
          stroke="#2b2420"
          strokeWidth="2"
        />
        <rect x="44" y="1" width="32" height="14" rx="2.5" fill="#c4622d" />
        <path d="M44 7h32" stroke="#8f4320" strokeWidth="1" />
        <rect x="80" y="4" width="26" height="11" rx="2" fill="#35607e" />
        <rect x="110" y="6" width="32" height="9" rx="4.5" fill="#3c4a36" />
        {/* cream top: roof, window band and the sloped nose */}
        <path
          d="M14 92V36q0-17 17-17h118q12 0 20 9l18 22q6 7 6 16v26z"
          fill="#efe7d6"
        />
        {/* rose lower body */}
        <path d="M14 58h179v28q0 8-8 8H22q-8 0-8-8z" fill="#d99a8c" />
        <path d="M14 58h179" stroke="#b97a6d" strokeWidth="1.2" />
        {/* windows */}
        <rect x="26" y="27" width="38" height="22" rx="4" fill="#2a3140" />
        <rect x="70" y="27" width="46" height="22" rx="4" fill="#2a3140" />
        <path d="M124 27h26q6 0 10 5l12 17h-48z" fill="#2a3140" />
        <path
          d="M30 31l10 0-12 14M76 31h8l-10 14"
          stroke="#55617a"
          strokeWidth="1.6"
          opacity=".7"
        />
        {/* door, handle, side stripe */}
        <path d="M120 27v63" stroke="#b97a6d" strokeWidth="1.2" />
        <rect x="126" y="62" width="9" height="2.6" rx="1.3" fill="#7d5048" />
        <path d="M14 72h179" stroke="#efe7d6" strokeWidth="3" />
        {/* lights and bumpers */}
        <rect x="186" y="62" width="9" height="8" rx="3" fill="#fff4d6" />
        <rect x="11" y="62" width="5" height="9" rx="2" fill="#e04a3a" />
        <rect x="178" y="88" width="20" height="6" rx="3" fill="#2b2420" />
        <rect x="8" y="88" width="18" height="6" rx="3" fill="#2b2420" />
        {/* wheel arches */}
        <path d="M30 94a22 22 0 0 1 44 0z" fill="#3a2a26" />
        <path d="M134 94a22 22 0 0 1 44 0z" fill="#3a2a26" />
      </g>
      {[52, 156].map((cx) => (
        <g key={cx} className="rt-wheel" data-cx={cx}>
          <circle cx={cx} cy="96" r="17" fill="#17191e" />
          <circle cx={cx} cy="96" r="8.5" fill="#c9c3b2" />
          <g className="rt-spin">
            <path
              d={`M${cx - 8} 96h16M${cx} 88v16`}
              stroke="#6e675d"
              strokeWidth="2.2"
            />
          </g>
          <circle cx={cx} cy="96" r="2.4" fill="#2b2420" />
        </g>
      ))}
    </svg>
  );
}
