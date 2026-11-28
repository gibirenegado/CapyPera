import React from 'react';
import { motion } from 'motion/react';

interface CapybaraCoinLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const CapybaraCoinLogo: React.FC<CapybaraCoinLogoProps> = ({ size = 'lg' }) => {
  const dims =
    size === 'sm' ? 'w-10 h-10' : size === 'md' ? 'w-16 h-16' : 'w-28 h-28 sm:w-32 sm:h-32';

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${dims}`}>
      <svg
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
        role="img"
        aria-label="CapyPera animated capybara biting a gold coin"
      >
        {/* Soft warm sage/sand ground shadow */}
        <ellipse cx="100" cy="174" rx="68" ry="12" fill="currentColor" opacity="0.10" />

        {/* Surrounding Coins (Left, Right, Foreground) */}
        <motion.g
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          {/* Back-left floating coin */}
          <circle cx="30" cy="134" r="14" fill="#F2B134" stroke="#B7791F" strokeWidth="2.5" />
          <circle cx="30" cy="134" r="9.5" stroke="#FCE59B" strokeWidth="1.5" strokeDasharray="3 2" />
          <text x="30" y="138" textAnchor="middle" fill="#744210" fontSize="11" fontWeight="800" fontFamily="sans-serif">
            ₱
          </text>
        </motion.g>

        <motion.g
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
        >
          {/* Back-right floating coin */}
          <circle cx="170" cy="128" r="13" fill="#F2B134" stroke="#B7791F" strokeWidth="2.5" />
          <circle cx="170" cy="128" r="8.5" stroke="#FCE59B" strokeWidth="1.5" />
          <text x="170" y="132" textAnchor="middle" fill="#744210" fontSize="10" fontWeight="800" fontFamily="sans-serif">
            ₱
          </text>
        </motion.g>

        {/* Resting stack of coins at bottom-left */}
        <g>
          <ellipse cx="46" cy="166" rx="15" ry="5.5" fill="#D69E2E" stroke="#975A16" strokeWidth="2" />
          <ellipse cx="46" cy="160" rx="15" ry="5.5" fill="#F6C445" stroke="#975A16" strokeWidth="2" />
          <ellipse cx="48" cy="154" rx="14" ry="5" fill="#FCD34D" stroke="#975A16" strokeWidth="2" />
        </g>

        {/* Resting coins at bottom-right */}
        <g>
          <ellipse cx="155" cy="166" rx="14" ry="5" fill="#D69E2E" stroke="#975A16" strokeWidth="2" />
          <ellipse cx="156" cy="160" rx="14" ry="5" fill="#F6C445" stroke="#975A16" strokeWidth="2" />
          <circle cx="174" cy="166" r="10" fill="#F2B134" stroke="#975A16" strokeWidth="2" />
          <text x="174" y="170" textAnchor="middle" fill="#744210" fontSize="9" fontWeight="800" fontFamily="sans-serif">
            ₱
          </text>
        </g>

        {/* Sitting Capybara Body & Head (gentle breathing bounce) */}
        <motion.g
          animate={{ y: [0, -2.5, 0] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          {/* Back plump sitting body */}
          <path
            d="M54 156C50 132 58 102 80 95C102 88 134 94 144 120C152 140 148 164 132 168C116 172 68 172 54 156Z"
            fill="#A67B5B"
            stroke="#5D4031"
            strokeWidth="3"
          />
          {/* Cozy lighter belly */}
          <ellipse cx="102" cy="144" rx="28" ry="20" fill="#C49A76" />

          {/* Sitting Front Paws */}
          <ellipse cx="83" cy="164" rx="10" ry="7" fill="#8C6245" stroke="#5D4031" strokeWidth="2.5" />
          <ellipse cx="117" cy="164" rx="10" ry="7" fill="#8C6245" stroke="#5D4031" strokeWidth="2.5" />

          {/* Back Ears */}
          <motion.ellipse
            cx="75"
            cy="55"
            rx="9"
            ry="11"
            transform="rotate(-18 75 55)"
            fill="#8C6245"
            stroke="#5D4031"
            strokeWidth="2.5"
            animate={{ rotate: [-18, -12, -18] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.ellipse
            cx="124"
            cy="54"
            rx="9"
            ry="11"
            transform="rotate(18 124 54)"
            fill="#8C6245"
            stroke="#5D4031"
            strokeWidth="2.5"
            animate={{ rotate: [18, 24, 18] }}
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* Capybara Head */}
          <rect
            x="61"
            y="54"
            width="78"
            height="62"
            rx="29"
            fill="#A67B5B"
            stroke="#5D4031"
            strokeWidth="3"
          />

          {/* Cute Snout */}
          <ellipse cx="100" cy="96" rx="27" ry="18" fill="#C49A76" stroke="#5D4031" strokeWidth="2.5" />

          {/* Relaxed Happy Eyes */}
          <path d="M76 77C78 73 83 73 85 77" stroke="#3A261B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M115 77C117 73 122 73 124 77" stroke="#3A261B" strokeWidth="2.8" strokeLinecap="round" />

          {/* Rosy Cheeks */}
          <ellipse cx="73" cy="87" rx="5.5" ry="3.5" fill="#E8998D" opacity="0.55" />
          <ellipse cx="127" cy="87" rx="5.5" ry="3.5" fill="#E8998D" opacity="0.55" />

          {/* Nose */}
          <ellipse cx="100" cy="89" rx="9" ry="5.5" fill="#5D4031" />

          {/* Gold Coin Bitten in Mouth (gentle chomp animation) */}
          <motion.g
            animate={{ rotate: [-4, 4, -4], y: [0, 1.5, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '100px', originY: '104px' }}
          >
            <circle cx="100" cy="109" r="15" fill="#F2B134" stroke="#975A16" strokeWidth="2.5" />
            <circle cx="100" cy="109" r="10.5" stroke="#FEF08A" strokeWidth="1.5" />
            <text
              x="100"
              y="113.5"
              textAnchor="middle"
              fill="#744210"
              fontSize="13"
              fontWeight="800"
              fontFamily="sans-serif"
            >
              ₱
            </text>
          </motion.g>

          {/* Upper Lip / Mouth Curve Overlapping Top of Coin */}
          <path
            d="M91 99C95 103 105 103 109 99"
            stroke="#5D4031"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="#C49A76"
          />

          {/* Tiny Golden Yuzu on Top of Head */}
          <circle cx="100" cy="44" r="9.5" fill="#F59E0B" stroke="#92400E" strokeWidth="2" />
          <path d="M100 34C103 29 109 29 111 32C107 35 103 35 100 34Z" fill="#4D7C0F" />
        </motion.g>
      </svg>
    </div>
  );
};
