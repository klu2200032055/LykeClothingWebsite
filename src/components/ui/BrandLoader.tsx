import React from 'react';
import { motion } from 'framer-motion';
import { LykheMonogram, LykheWordmark } from '../brand/LykheLogos';

export function BrandLoader({ label = 'Preparing Atelier' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading LYKHÉ"
      className="flex min-h-[60vh] w-full flex-col items-center justify-center gap-5 bg-ivory px-6"
    >
      <motion.div
        initial={{ opacity: 0.35, scale: 0.96 }}
        animate={{ opacity: [0.35, 1, 0.35], scale: [0.98, 1.02, 0.98] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
        className="flex flex-col items-center gap-3 text-obsidian"
      >
        <LykheMonogram className="h-11 w-11" />
        <LykheWordmark className="text-xl tracking-[0.34em]" />
      </motion.div>
      <div className="h-px w-24 overflow-hidden bg-sand">
        <motion.div
          className="h-full w-10 bg-obsidian"
          animate={{ x: ['-100%', '260%'] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <span className="text-[10px] uppercase tracking-[0.24em] text-stone">{label}</span>
    </div>
  );
}
