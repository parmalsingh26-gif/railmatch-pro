import React from 'react';
import { cn } from '../../lib/cn';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  light?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 34,
  showWordmark = false,
  subtitle,
  light = false,
  className,
}: BrandLogoProps) {
  const emblem = (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className="shrink-0 drop-shadow-sm"
    >
      <defs>
        <linearGradient id="irmlogo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0E4242" />
          <stop offset="100%" stopColor="#061D1D" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#irmlogo-bg)" />
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="none"
        stroke="#5FE3BE"
        strokeOpacity="0.3"
        strokeWidth="1.2"
      />
      <path
        d="M13 22h26l-5.5-5.5a2.6 2.6 0 0 1 3.7-3.7l9.8 9.8a2.6 2.6 0 0 1 0 3.7l-9.8 9.8a2.6 2.6 0 0 1-3.7-3.7L39 27H13a2.5 2.5 0 0 1 0-5z"
        fill="#FBF8F3"
      />
      <path
        d="M51 33.5H25l5.5 5.5a2.6 2.6 0 0 1-3.7 3.7L17 32.9a2.6 2.6 0 0 1 0-3.7l9.8-9.8a2.6 2.6 0 0 1 3.7 3.7L25 28.5h26a2.5 2.5 0 0 1 0 5z"
        fill="#5FE3BE"
      />
      <rect x="11" y="47" width="42" height="3.5" rx="1.75" fill="#0D6B5E" />
      <rect x="11" y="52.5" width="42" height="2.8" rx="1.4" fill="#E06D35" />
      <circle cx="53" cy="13" r="3" fill="#E57B44" />
    </svg>
  );

  if (!showWordmark) {
    return <span className={cn('inline-flex items-center justify-center', className)}>{emblem}</span>;
  }

  return (
    <span className={cn('inline-flex items-center gap-2.5 text-left', className)}>
      {emblem}
      <span className="leading-tight min-w-0">
        <span
          className={cn(
            'block font-extrabold text-[15px] tracking-tight whitespace-nowrap',
            light ? 'text-[#FBF8F3]' : 'text-[#0A2E2E] dark:text-[#F4F1EA]'
          )}
        >
          IR<span className={light ? 'text-[#5FE3BE]' : 'text-[#0D6B5E] dark:text-teal-400'}>Mutual</span>
        </span>
        {subtitle && (
          <span
            className={cn(
              'block text-[10px] font-medium whitespace-nowrap',
              light ? 'text-[#CBE0DC]' : 'text-[#5C625F] dark:text-[#98A29E]'
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
