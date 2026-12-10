/**
 * Scribe's mark and name: the launcher icon (public/everyapp-icon.svg) drawn
 * inline, then the name. Its height follows `--o-brand-h` inside `o-brand`,
 * as OpenSEO's wordmark does.
 */
export function Wordmark() {
  return (
    <span className="o-wordmark o-scribe-mark">
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <g
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect
            x="19"
            y="8"
            width="26"
            height="30"
            rx="5"
            fill="#fff"
            stroke="#2859c5"
          />
          <path stroke="#2859c5" d="M31 17h8M33 24h6M33 31h6" />
          <rect
            x="8"
            y="3.5"
            width="14"
            height="23"
            rx="7"
            fill="#8fbffa"
            stroke="#2859c5"
          />
          <path
            stroke="#2859c5"
            d="M3 21c0 6.6 5.4 12 12 12s12-5.4 12-12M15 33v11M8.5 44.5h13"
          />
        </g>
      </svg>
      <span>Scribe</span>
    </span>
  );
}
