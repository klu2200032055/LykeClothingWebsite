import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useToast } from '../../contexts/ToastContext';
import { subscribeNewsletter } from '../../services/catalogService';
import { LykheLogo } from '../brand/LykheLogos';

export function Footer() {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await subscribeNewsletter(email);
    showToast(res.message, res.success ? 'success' : 'error');
    if (res.success) setEmail('');
    setSubmitting(false);
  };

  return (
    <footer className="border-t border-charcoal bg-obsidian text-ivory">
      <div className="container-editorial py-16 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Brand & Newsletter */}
          <div className="lg:col-span-5 space-y-6">
            <Link to="/" className="inline-block text-ivory transition-opacity hover:opacity-80" aria-label="LYKHÉ Home">
              <LykheLogo variant="horizontal" size="lg" />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-stone-light">
              An independent international fashion house uniting modern luxury streetwear, architectural tailoring, natural European fibers, and real-asset digital try-on.
            </p>
            <form onSubmit={handleSubmit} className="max-w-sm pt-2">
              <label htmlFor="footer-newsletter" className="text-[10px] uppercase tracking-[0.22em] text-sand">
                The Journal &amp; Private Access
              </label>
              <div className="mt-3 flex items-center border-b border-stone pb-2 focus-within:border-ivory">
                <input
                  id="footer-newsletter"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full bg-transparent text-sm text-ivory placeholder:text-stone focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-ivory transition-opacity hover:opacity-70"
                >
                  Join <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          </div>

          {/* Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div className="space-y-4">
              <h4 className="text-[10px] font-medium uppercase tracking-[0.22em] text-sand">Collections</h4>
              <ul className="space-y-2.5 text-sm text-stone-light">
                <li><Link to="/shop" className="hover:text-ivory transition-colors">Shop All</Link></li>
                <li><Link to="/collections/women" className="hover:text-ivory transition-colors">Women</Link></li>
                <li><Link to="/collections/men" className="hover:text-ivory transition-colors">Men</Link></li>
                <li><Link to="/shop?category=outerwear" className="hover:text-ivory transition-colors">Outerwear</Link></li>
                <li><Link to="/shop?category=knitwear" className="hover:text-ivory transition-colors">Cashmere &amp; Knit</Link></li>
                <li><Link to="/shop?category=objects" className="hover:text-ivory transition-colors">Leather &amp; Objects</Link></li>
              </ul>
            </div>

            <div className="space-y-4">
              <h4 className="text-[10px] font-medium uppercase tracking-[0.22em] text-sand">Maison</h4>
              <ul className="space-y-2.5 text-sm text-stone-light">
                <li><Link to="/virtual-studio" className="hover:text-ivory transition-colors">Virtual 3D Studio</Link></li>
                <li><Link to="/ai-try-on" className="hover:text-ivory transition-colors">AI Virtual Try-On</Link></li>
                <li><Link to="/style-recommendation" className="hover:text-ivory transition-colors">AI Style Advisor</Link></li>
                <li><Link to="/brand" className="hover:text-ivory transition-colors">Brand Identity &amp; Logos</Link></li>
                <li><Link to="/about" className="hover:text-ivory transition-colors">Our Story</Link></li>
                <li><Link to="/journal" className="hover:text-ivory transition-colors">Campaign Journal</Link></li>
                <li><Link to="/admin" className="hover:text-ivory transition-colors">Admin Console</Link></li>
              </ul>
            </div>

            <div className="space-y-4 col-span-2 sm:col-span-1">
              <h4 className="text-[10px] font-medium uppercase tracking-[0.22em] text-sand">Flagships</h4>
              <ul className="space-y-2.5 text-sm text-stone-light">
                <li>Paris — 18 Rue de Saintonge</li>
                <li>Milan — Via Brera 28</li>
                <li>Tokyo — Minami-Aoyama 5</li>
                <li>New York — 42 Mercer Street</li>
                <li className="pt-2 text-xs text-stone">client@lykhe-atelier.com</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-4 border-t border-graphite/60 pt-8 text-[11px] text-stone sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} LYKHÉ. All rights reserved.</p>
          <div className="flex flex-wrap gap-6 uppercase tracking-[0.16em]">
            <Link to="/about" className="hover:text-ivory">Privacy</Link>
            <Link to="/about" className="hover:text-ivory">Terms</Link>
            <Link to="/about" className="hover:text-ivory">Shipping &amp; Returns</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
