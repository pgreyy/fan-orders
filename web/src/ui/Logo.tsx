/** The mark. Its square and bar swap colours in dark mode, through --mark and --mark-bar. The share pictures have no styles, so they pass both. */
export const Logo = ({ size = 36, square = "var(--mark)", bar = "var(--mark-bar)" }: { size?: number; square?: string; bar?: string }) => (
  <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true">
    <rect x="2" y="2" width="92" height="92" rx="24" fill={square} />
    <rect x="22" y="18" width="13" height="60" rx="6.5" fill={bar} />
    <path d="M39 46V44A28 28 0 0 1 67 18H75V20A28 28 0 0 1 47 46Z" fill="#FFC93C" />
    <path d="M39 50H47A28 28 0 0 1 75 76V78H67A28 28 0 0 1 39 52Z" fill="#2F6BFF" />
  </svg>
);
