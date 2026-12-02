import { cn } from '@/lib/utils';

interface CasaPlanIconProps {
  className?: string;
}

export function CasaPlanIcon({ className }: CasaPlanIconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('w-9 h-9 shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cp-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0d9488" />
          <stop offset="52%" stopColor="#0f766e" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
        <linearGradient id="cp-spark" x1="25" y1="28" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#cp-bg)" />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="15"
        stroke="#ffffff"
        strokeOpacity="0.25"
        strokeWidth="1.25"
      />
      <path
        d="M14.5 29.5L30.2 16.2C31.24 15.32 32.76 15.32 33.8 16.2L49.5 29.5"
        stroke="#ffffff"
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.8 28.5V45.5C19.8 47.7 21.6 49.5 23.8 49.5H40.2C42.4 49.5 44.2 47.7 44.2 45.5V28.5"
        stroke="#ffffff"
        strokeWidth="3.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M25.5 37.2L30 41.7L39.2 31.8"
        stroke="url(#cp-spark)"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="44.5" cy="18" r="2.7" fill="#fde047" />
    </svg>
  );
}
