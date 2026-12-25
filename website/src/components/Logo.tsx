import { useId } from 'react';

interface RustyDBLogoProps {
  /** Pixel size of the square emblem. */
  size?: number;
  /** Render the "RustyDB" wordmark next to the emblem. */
  showWordmark?: boolean;
  className?: string;
  /** Accessible title. Pass an empty string when the logo is purely decorative. */
  title?: string;
}

/**
 * RustyDB emblem — a forged-steel hex nut housing a stacked storage core.
 * The molten-copper top slab represents the hot, memory-first KV path; the split
 * middle slab represents dual-mode (KV | SQL) storage; the steel base slab is
 * the durable WAL / snapshot layer.
 */
export function RustyDBLogo({ size = 32, showWordmark = false, className = '', title = 'RustyDB' }: RustyDBLogoProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const moltenId = `rdb-molten-${uid}`;
  const steelId = `rdb-steel-${uid}`;
  const decorative = title === '';

  const emblem = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative || showWordmark ? undefined : 'img'}
      aria-hidden={decorative || showWordmark ? true : undefined}
      aria-label={decorative || showWordmark ? undefined : title}
      className="shrink-0"
    >
      <defs>
        <linearGradient id={moltenId} x1="9" y1="9" x2="23" y2="13" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FF7340" />
          <stop offset="1" stopColor="#E85D2A" />
        </linearGradient>
        <linearGradient id={steelId} x1="16" y1="2" x2="16" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1B1F28" />
          <stop offset="1" stopColor="#111318" />
        </linearGradient>
      </defs>

      {/* Forged hex nut body */}
      <path
        d="M16 1.75 28.35 8.875v14.25L16 30.25 3.65 23.125V8.875L16 1.75Z"
        fill={`url(#${steelId})`}
        stroke="#3A4152"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Inner machined bevel */}
      <path
        d="M16 4.6 25.9 10.3v11.4L16 27.4 6.1 21.7V10.3L16 4.6Z"
        stroke="#232732"
        strokeWidth="0.75"
        strokeLinejoin="round"
      />

      {/* Molten hot path — memory-first KV slab */}
      <rect x="9" y="9.25" width="14" height="3.5" rx="1" fill={`url(#${moltenId})`} />
      {/* Dual-mode split slab: KV | SQL */}
      <rect x="9" y="14.25" width="5.25" height="3.5" rx="1" fill="#E85D2A" fillOpacity="0.55" />
      <rect x="15.5" y="14.25" width="7.5" height="3.5" rx="1" fill="#94A3B8" />
      {/* Durable WAL / snapshot base slab */}
      <rect x="9" y="19.25" width="14" height="3.5" rx="1" fill="#475569" />
      {/* SQL row rivets */}
      <rect x="17" y="15.6" width="4.5" height="0.8" rx="0.4" fill="#0A0B0E" fillOpacity="0.55" />
      <circle cx="11" cy="21" r="0.75" fill="#E85D2A" />
    </svg>
  );

  if (!showWordmark) {
    return <span className={`inline-flex ${className}`}>{emblem}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`} aria-label={decorative ? undefined : title} role={decorative ? undefined : 'img'}>
      {emblem}
      <span className="font-display text-[1.125rem] font-semibold leading-none tracking-tight text-[#F1F5F9]" aria-hidden="true">
        Rusty<span className="text-[#E85D2A]">DB</span>
      </span>
    </span>
  );
}

export default RustyDBLogo;
