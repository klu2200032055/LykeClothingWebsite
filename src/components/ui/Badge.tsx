import React from 'react';
import { cn } from '../../lib/utils';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'dark' | 'sand' | 'outline';
  className?: string;
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  const styles = {
    default: 'bg-ivory/90 text-obsidian backdrop-blur-sm',
    dark: 'bg-obsidian text-ivory',
    sand: 'bg-sand-light text-espresso',
    outline: 'border border-obsidian/20 text-obsidian',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em]',
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
