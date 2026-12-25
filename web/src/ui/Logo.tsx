export const Logo = ({ back = "var(--sky)", body = "currentColor" }: { back?: string; body?: string }) => (
  <svg width="40" height="34" viewBox="0 0 80 68" aria-hidden="true">
    <path d="M20 40 2 22l-2 7 16 20z" fill={body} />
    <path d="M16 42C18 24 34 16 48 19c4-12 20-13 24 0l8 4-8 4c0 20-14 33-34 33-14 0-23-8-22-18z" fill={body} />
    <path d="M38 60c20 0 34-13 34-31-8 8-28 8-34 31z" fill={back} />
    <path d="M20 41c8-12 22-13 30-6-5 13-18 17-29 14z" fill="#2F6BFF" />
    <circle cx="63" cy="19" r="2.6" fill={back} />
  </svg>
);
