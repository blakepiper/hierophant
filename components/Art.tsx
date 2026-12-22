export function Seal({ size = 34 }: { size?: number }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="-30 -30 60 60"
      fill="none"
      stroke="currentColor"
    >
      <circle r="27" strokeWidth="1.5" />
      <circle r="21" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 45 + ')'}
          d="M0 -27 L4 -6 L0 -2 L-4 -6Z"
          fill={i % 2 ? 'var(--paper)' : 'currentColor'}
        />
      ))}
      <circle r="4" fill="currentColor" />
    </svg>
  );
}
