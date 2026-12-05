import React from 'react';
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  Car,
  CreditCard,
  Coffee,
  Film,
  HeartPulse,
  Home,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { Transaction } from '../types/finance';

export const VIVID_CHART_COLORS = [
  '#FF6B35',
  '#16A34A',
  '#0D9488',
  '#3B82F6',
  '#F59E0B',
  '#EC4899',
];

interface TileStyle {
  bg: string;
  Icon: React.FC<{ className?: string }>;
}

export function getTransactionTileStyle(tx: Pick<Transaction, 'type' | 'category' | 'platform' | 'merchant'>): TileStyle {
  if (tx.type === 'income') {
    return { bg: 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25', Icon: ArrowUpRight };
  }
  if (tx.type === 'transfer') {
    return { bg: 'bg-sky-500 text-white shadow-sm shadow-sky-500/25', Icon: ArrowLeftRight };
  }
  if (tx.category === 'Cash Withdrawal') {
    return { bg: 'bg-rose-600 text-white shadow-sm shadow-rose-600/25', Icon: ArrowDownToLine };
  }
  if (tx.type === 'payment') {
    return { bg: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25', Icon: CreditCard };
  }

  const hay = `${tx.category} ${tx.platform} ${tx.merchant}`.toLowerCase();
  if (hay.includes('coffee') || hay.includes('cafe') || hay.includes('starbucks')) {
    return { bg: 'bg-amber-500 text-white shadow-sm shadow-amber-500/25', Icon: Coffee };
  }
  if (hay.includes('food') || hay.includes('dining') || hay.includes('lunch') || hay.includes('dinner') || hay.includes('jollibee') || hay.includes('restaurant')) {
    return { bg: 'bg-green-600 text-white shadow-sm shadow-green-600/25', Icon: Utensils };
  }
  if (hay.includes('grocer') || hay.includes('supermarket') || hay.includes('puregold') || hay.includes('sm market')) {
    return { bg: 'bg-orange-500 text-white shadow-sm shadow-orange-500/25', Icon: ShoppingCart };
  }
  if (hay.includes('transport') || hay.includes('grab') || hay.includes('uber') || hay.includes('gas') || hay.includes('fuel') || hay.includes('commute')) {
    return { bg: 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25', Icon: Car };
  }
  if (hay.includes('bill') || hay.includes('util') || hay.includes('meralco') || hay.includes('maynilad') || hay.includes('internet') || hay.includes('pldt') || hay.includes('globe') || hay.includes('smart')) {
    return { bg: 'bg-teal-600 text-white shadow-sm shadow-teal-600/25', Icon: Receipt };
  }
  if (hay.includes('rent') || hay.includes('housing') || hay.includes('condo')) {
    return { bg: 'bg-blue-600 text-white shadow-sm shadow-blue-600/25', Icon: Home };
  }
  if (hay.includes('health') || hay.includes('med') || hay.includes('pharmacy') || hay.includes('mercury') || hay.includes('watsons')) {
    return { bg: 'bg-teal-500 text-white shadow-sm shadow-teal-500/25', Icon: HeartPulse };
  }
  if (hay.includes('entertain') || hay.includes('movie') || hay.includes('netflix') || hay.includes('spotify')) {
    return { bg: 'bg-pink-500 text-white shadow-sm shadow-pink-500/25', Icon: Film };
  }
  if (hay.includes('load') || hay.includes('mobile') || hay.includes('phone')) {
    return { bg: 'bg-cyan-600 text-white shadow-sm shadow-cyan-600/25', Icon: Smartphone };
  }
  if (tx.platform && tx.platform !== 'In-Store') {
    return { bg: 'bg-rose-500 text-white shadow-sm shadow-rose-500/25', Icon: ShoppingBag };
  }
  return { bg: 'bg-[#15803D] text-white shadow-sm shadow-emerald-600/25', Icon: Wallet };
}

export const CategoryIconTile: React.FC<{
  tx: Pick<Transaction, 'type' | 'category' | 'platform' | 'merchant'>;
  size?: 'sm' | 'md';
}> = ({ tx, size = 'md' }) => {
  const { bg, Icon } = getTransactionTileStyle(tx);
  const dims = size === 'sm' ? 'w-9 h-9 rounded-xl' : 'w-10 h-10 rounded-xl';
  const iconDims = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';
  return (
    <div className={`${dims} ${bg} flex items-center justify-center shrink-0`}>
      <Icon className={iconDims} />
    </div>
  );
};

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening';

export function getGreetingInfo(now: Date = new Date()): {
  greeting: string;
  dateLabel: string;
  period: GreetingPeriod;
} {
  const hour = now.getHours();
  const period: GreetingPeriod =
    hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const greeting =
    period === 'morning'
      ? 'Good Morning'
      : period === 'afternoon'
        ? 'Good Afternoon'
        : 'Good Evening';
  const dateLabel = `Today, ${now.toLocaleDateString('en-PH', {
    month: 'long',
    day: 'numeric',
  })}`;
  return { greeting, dateLabel, period };
}

export function formatDayGroupLabel(dateISO: string): string {
  const dayStr = dateISO.slice(0, 10);
  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yesterdayISO = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;

  if (dayStr === todayISO) return 'Today';
  if (dayStr === yesterdayISO) return 'Yesterday';

  const [y, m, d] = dayStr.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dayStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: y !== now.getFullYear() ? 'numeric' : undefined,
  });
}
