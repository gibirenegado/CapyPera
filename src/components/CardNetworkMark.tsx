import React from 'react';
import type { CardNetwork } from '../types/finance';

export function inferCardNetwork(cardName?: string, explicit?: CardNetwork): CardNetwork {
  if (explicit) return explicit;
  const name = (cardName || '').toLowerCase();
  if (name.includes('master')) return 'mastercard';
  if (name.includes('amex') || name.includes('american express')) return 'amex';
  if (name.includes('jcb')) return 'jcb';
  if (name.includes('unionpay') || name.includes('union pay')) return 'unionpay';
  if (name.includes('discover')) return 'discover';
  if (name.includes('visa')) return 'visa';
  return 'mastercard';
}

export function getCardNetworkLabel(network?: CardNetwork): string {
  switch (network) {
    case 'visa':
      return 'Visa';
    case 'mastercard':
      return 'Mastercard';
    case 'amex':
      return 'AMEX';
    case 'jcb':
      return 'JCB';
    case 'unionpay':
      return 'UnionPay';
    case 'discover':
      return 'Discover';
    default:
      return 'Card';
  }
}

export const CardNetworkMark: React.FC<{
  network?: CardNetwork;
  cardName?: string;
  size?: 'sm' | 'md';
}> = ({ network, cardName, size = 'sm' }) => {
  const resolved = inferCardNetwork(cardName, network);

  if (resolved === 'mastercard') {
    const circleClass = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
    return (
      <div className="flex items-center -space-x-1.5 shrink-0" title="Mastercard" aria-label="Mastercard">
        <span className={`${circleClass} rounded-full bg-[#EB001B]/95`} />
        <span className={`${circleClass} rounded-full bg-[#F79E1B]/95`} />
      </div>
    );
  }

  if (resolved === 'visa') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-white/15 border border-white/25 px-1.5 py-0.5 font-extrabold italic tracking-wider text-white shrink-0 ${
          size === 'md' ? 'text-[11px]' : 'text-[10px]'
        }`}
        title="Visa"
      >
        VISA
      </span>
    );
  }

  if (resolved === 'amex') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-[#006FCF]/90 border border-white/40 px-1.5 py-0.5 font-extrabold tracking-tight text-white shrink-0 ${
          size === 'md' ? 'text-[10px]' : 'text-[9px]'
        }`}
        title="American Express"
      >
        AMEX
      </span>
    );
  }

  if (resolved === 'jcb') {
    return (
      <span
        className="inline-flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 font-extrabold tracking-tight text-slate-900 shrink-0"
        title="JCB"
      >
        <span className="w-1.5 h-3 rounded-[2px] bg-[#0B4EA2]" />
        <span className="w-1.5 h-3 rounded-[2px] bg-[#E51D2B]" />
        <span className="w-1.5 h-3 rounded-[2px] bg-[#008C45]" />
        <span className={`${size === 'md' ? 'text-[10px]' : 'text-[9px]'} ml-0.5 leading-none`}>JCB</span>
      </span>
    );
  }

  if (resolved === 'unionpay') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md bg-gradient-to-r from-[#D92323] via-[#00447C] to-[#007B84] border border-white/30 px-1.5 py-0.5 font-bold tracking-tight text-white shrink-0 ${
          size === 'md' ? 'text-[10px]' : 'text-[9px]'
        }`}
        title="UnionPay"
      >
        UnionPay
      </span>
    );
  }

  if (resolved === 'discover') {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md bg-white/15 border border-white/25 px-1.5 py-0.5 font-bold tracking-tight text-white shrink-0 ${
          size === 'md' ? 'text-[10px]' : 'text-[9px]'
        }`}
        title="Discover"
      >
        <span>DISC</span>
        <span className="w-2.5 h-2.5 rounded-full bg-orange-400" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md bg-white/15 border border-white/25 px-1.5 py-0.5 font-bold tracking-wider text-white shrink-0 ${
        size === 'md' ? 'text-[10px]' : 'text-[9px]'
      }`}
      title="Card"
    >
      CARD
    </span>
  );
};
