import React, { useId } from 'react';
import { motion } from 'motion/react';

interface CapybaraCoinLogoProps {
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
}

export const CapybaraCoinLogo: React.FC<CapybaraCoinLogoProps> = ({
  size = 'lg',
  animated = true,
}) => {
  const rawId = useId().replace(/:/g, '');
  const badgeGradId = `capyBadgeGrad_${rawId}`;
  const coinGradId = `capyCoinGrad_${rawId}`;

  const dims =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'md'
        ? 'w-14 h-14'
        : 'w-20 h-20 sm:w-24 sm:h-24';

  return (
    <div className={`relative inline-flex items-center justify-center select-none shrink-0 ${dims}`}>
      <svg
        viewBox="0 0 512 512"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-sm"
        role="img"
        aria-label="CapyPera minimalist emblem"
      >
        <defs>
          <linearGradient id={badgeGradId} x1="48" y1="32" x2="464" y2="480" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#16A34A" />
            <stop offset="55%" stopColor="#15803D" />
            <stop offset="100%" stopColor="#0F5132" />
          </linearGradient>
          <linearGradient id={coinGradId} x1="292" y1="102" x2="396" y2="206" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {/* Minimalist Squircle Badge */}
        <rect width="512" height="512" rx="124" fill="#15803D" />
        <rect width="512" height="512" rx="124" fill={`url(#${badgeGradId})`} />
        <rect
          x="10"
          y="10"
          width="492"
          height="492"
          rx="116"
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="4"
        />

        {/* Minimalist Capybara Geometric Profile */}
        <g>
          {/* Subtle Back Ear */}
          <circle cx="178" cy="186" r="28" fill="#D1FAE5" fillOpacity="0.88" />
          {/* Clean Capybara Silhouette Bust */}
          <path
            d="M 140 388 C 138 308 152 212 198 184 C 234 162 308 166 346 190 C 374 208 382 238 378 268 C 374 294 352 308 318 310 L 292 310 C 288 338 296 364 310 388 Z"
            fill="#FDFBF7"
          />
          {/* Calm Closed Eye Arc */}
          <path
            d="M 248 228 Q 266 238 284 228"
            stroke="#14532D"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
          {/* Minimal Snout Accent */}
          <ellipse cx="348" cy="236" rx="9" ry="7" fill="#14532D" />
        </g>

        {/* Floating Peso Coin Crest */}
        <motion.g
          animate={animated ? { y: [0, -6, 0] } : undefined}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <circle
            cx="346"
            cy="148"
            r="56"
            fill={`url(#${coinGradId})`}
            stroke="#15803D"
            strokeWidth="10"
          />
          {/* Minimalist Geometric Peso (₱) */}
          <path
            d="M 332 174 V 122 H 352 C 363 122 370 128 370 137 C 370 146 363 152 352 152 H 332"
            stroke="#14532D"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M 323 134 H 376 M 323 146 H 376"
            stroke="#14532D"
            strokeWidth="7"
            strokeLinecap="round"
          />
        </motion.g>
      </svg>
    </div>
  );
};

interface CapyPeraWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  align?: 'left' | 'center';
}

export const CapyPeraWordmark: React.FC<CapyPeraWordmarkProps> = ({
  size = 'md',
  showTagline = false,
  align = 'left',
}) => {
  const titleCls =
    size === 'sm'
      ? 'text-[1.08rem]'
      : size === 'md'
        ? 'text-[1.22rem]'
        : 'text-2xl sm:text-3xl';

  const taglineCls =
    size === 'lg'
      ? 'text-xs sm:text-sm mt-1'
      : 'text-[11px] mt-0.5';

  return (
    <div className={`min-w-0 ${align === 'center' ? 'text-center' : 'text-left'}`}>
      <span
        className={`font-display inline-flex items-baseline tracking-[-0.03em] leading-none select-none ${titleCls}`}
      >
        <span className="font-semibold text-[var(--capy-text)]">Capy</span>
        <span className="font-bold bg-gradient-to-r from-[#15803D] to-[#16A34A] dark:from-[#22C55E] dark:to-[#4ADE80] bg-clip-text text-transparent">
          Pera
        </span>
      </span>
      {showTagline && (
        <p className={`font-medium text-[var(--capy-text-muted)] tracking-[0.005em] truncate ${taglineCls}`}>
          Your Companion for Every Peso
        </p>
      )}
    </div>
  );
};
