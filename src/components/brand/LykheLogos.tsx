import React from 'react';
import { cn } from '../../lib/utils';

interface MarkProps {
  className?: string;
}

/**
 * CONCEPT A (RECOMMENDED SIGNATURE): Abstract Hidden LK Monogram
 * A sculptural architectural L cradles a floating mitered chevron (K).
 * At first glance it reads as a geometric luxury fashion emblem;
 * upon closer inspection, the L and K share a single negative-space spine.
 * Engineered with clean flat polygons for crisp chest embroidery,
 * woven neck labels, metal hardware, debossed packaging, and 16px favicons.
 */
export function LykheMonogram({ className }: MarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-hidden="true"
    >
      {/* Structural L spine & extended architectural foot */}
      <path d="M16 10H22V48H48V54H16V10Z" fill="currentColor" />
      {/* Detached precision-cut K chevron resting inside the negative space */}
      <path d="M48 10H40.8L25.4 29L40.8 44H48L32.8 29L48 10Z" fill="currentColor" />
    </svg>
  );
}

/**
 * CONCEPT B: Abstract Atelier Seam / Folded Twill Symbol
 * Two interlocking opposing geometric bands evoking folded garment tape
 * and raw architectural tension across a diagonal tailoring axis.
 */
export function LykheSymbolB({ className }: MarkProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-hidden="true"
    >
      <path d="M12 12H36L28 20H20V44L12 52V12Z" fill="currentColor" />
      <path d="M52 52H28L36 44H44V20L52 12V52Z" fill="currentColor" />
      <path d="M23 41L41 23L44 26L26 44L23 41Z" fill="currentColor" />
    </svg>
  );
}

/**
 * CONCEPT C: Bespoke LYKHÉ Typographic Detail
 * Editorial serif wordmark where a sculpted diagonal acute bar sits
 * asymmetrically above the final E, balancing the wide-tracked proportions.
 */
export function LykheWordmark({
  className,
  showBespokeRule = false,
}: {
  className?: string;
  showBespokeRule?: boolean;
}) {
  return (
    <span
      className={cn(
        'relative inline-flex items-baseline font-serif font-normal uppercase tracking-[0.28em] leading-none select-none',
        className
      )}
    >
      <span>LYKHÉ</span>
      {showBespokeRule && (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-[1px] w-4 self-center bg-current opacity-65"
        />
      )}
    </span>
  );
}

interface LockupProps {
  variant?: 'horizontal' | 'stacked' | 'mark' | 'wordmark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}

/**
 * Official Primary Brand Signature: Concept A (Hidden LK Monogram) + LYKHÉ Wordmark.
 */
export function LykheLogo({
  variant = 'horizontal',
  size = 'md',
  className,
  markClassName,
  wordmarkClassName,
}: LockupProps) {
  const sizes = {
    sm: { mark: 'h-5 w-5', text: 'text-lg tracking-[0.26em]', gap: 'gap-2' },
    md: { mark: 'h-6 w-6', text: 'text-2xl tracking-[0.28em]', gap: 'gap-2.5' },
    lg: { mark: 'h-9 w-9', text: 'text-4xl tracking-[0.28em]', gap: 'gap-3.5' },
    xl: { mark: 'h-14 w-14', text: 'text-5xl tracking-[0.3em]', gap: 'gap-4' },
  }[size];

  if (variant === 'mark') {
    return <LykheMonogram className={cn(sizes.mark, markClassName, className)} />;
  }

  if (variant === 'wordmark') {
    return <LykheWordmark className={cn(sizes.text, wordmarkClassName, className)} />;
  }

  if (variant === 'stacked') {
    return (
      <span className={cn('inline-flex flex-col items-center', sizes.gap, className)}>
        <LykheMonogram className={cn(sizes.mark, markClassName)} />
        <LykheWordmark className={cn(sizes.text, wordmarkClassName)} />
      </span>
    );
  }

  return (
    <span className={cn('inline-flex items-center', sizes.gap, className)}>
      <LykheMonogram className={cn(sizes.mark, markClassName)} />
      <LykheWordmark className={cn(sizes.text, wordmarkClassName)} />
    </span>
  );
}
