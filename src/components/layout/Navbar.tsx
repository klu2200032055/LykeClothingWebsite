import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Menu, Search, ShieldCheck, ShoppingBag, User, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useWishlist } from '../../contexts/WishlistContext';
import { LykheLogo } from '../brand/LykheLogos';
import { cn, formatCurrency } from '../../lib/utils';
import { fetchProducts } from '../../services/catalogService';
import type { Product } from '../../types';

const NAV_LINKS = [
  { label: 'Shop', to: '/shop' },
  { label: 'Women', to: '/collections/women' },
  { label: 'Men', to: '/collections/men' },
  { label: '3D Studio', to: '/virtual-studio' },
  { label: 'AI Try-On', to: '/ai-try-on' },
  { label: 'Style AI', to: '/style-recommendation' },
];

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { itemCount, openCart } = useCart();
  const { productIds: wishlistIds } = useWishlist();
  const { user } = useAuth();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [allProducts, setAllProducts] = useState<Product[]>([]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (searchOpen && allProducts.length === 0) {
      fetchProducts().then(setAllProducts);
    }
  }, [searchOpen, allProducts.length]);

  const filtered = query.trim()
    ? allProducts.filter((p) => {
        const q = query.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          p.subtitle.toLowerCase().includes(q)
        );
      })
    : allProducts.slice(0, 4);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/shop?search=${encodeURIComponent(query.trim())}`);
    setSearchOpen(false);
  };

  const handleNavClick = (to: string) => {
    if (to === '/#atelier-3d') {
      if (location.pathname !== '/') {
        navigate('/');
        setTimeout(() => {
          document.getElementById('atelier-3d')?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      } else {
        document.getElementById('atelier-3d')?.scrollIntoView({ behavior: 'smooth' });
      }
      setMobileOpen(false);
      return;
    }
    navigate(to);
  };

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-30 w-full transition-all duration-300',
          scrolled
            ? 'border-b border-sand bg-ivory/95 backdrop-blur-md shadow-[0_2px_20px_rgba(14,14,13,0.03)]'
            : 'border-b border-sand-light/70 bg-ivory'
        )}
      >
        <div className="container-editorial flex h-16 items-center justify-between gap-4 sm:h-[72px]">
          {/* Left: Mobile toggle + Desktop Nav */}
          <div className="flex items-center gap-6">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-1 text-obsidian lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5 stroke-[1.5]" />
            </button>

            <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
              {NAV_LINKS.slice(0, 4).map((link) => (
                <button
                  key={link.label}
                  onClick={() => handleNavClick(link.to)}
                  data-active={location.pathname === link.to}
                  className="nav-link"
                >
                  {link.label}
                </button>
              ))}
            </nav>
          </div>

          {/* Center: LYKHÉ Monogram & Wordmark */}
          <Link
            to="/"
            className="text-obsidian transition-opacity hover:opacity-75"
            aria-label="LYKHÉ Home"
          >
            <LykheLogo variant="horizontal" size="md" markClassName="h-5 w-5 sm:h-6 sm:w-6" wordmarkClassName="text-xl sm:text-[26px]" />
          </Link>

          {/* Right: Secondary Nav + Icons */}
          <div className="flex items-center gap-4 sm:gap-5">
            <nav className="hidden items-center gap-6 lg:flex mr-2" aria-label="Secondary navigation">
              {NAV_LINKS.slice(4).map((link) => (
                <Link
                  key={link.label}
                  to={link.to}
                  data-active={location.pathname === link.to}
                  className="nav-link"
                >
                  {link.label}
                </Link>
              ))}
            </nav>

            <button
              onClick={() => setSearchOpen(true)}
              className="p-1 text-obsidian transition-colors hover:text-stone"
              aria-label="Search collection"
            >
              <Search className="h-[18px] w-[18px] stroke-[1.5]" />
            </button>

            <Link
              to="/account?tab=wishlist"
              className="relative hidden p-1 text-obsidian transition-colors hover:text-stone sm:block"
              aria-label="Wishlist"
            >
              <Heart className="h-[18px] w-[18px] stroke-[1.5]" />
              {wishlistIds.length > 0 && (
                <span className="absolute -right-1 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-obsidian text-[8px] font-medium text-ivory">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              to={user ? '/account' : '/auth'}
              className="p-1 text-obsidian transition-colors hover:text-stone"
              aria-label={user ? 'Account' : 'Sign in'}
            >
              <User className="h-[18px] w-[18px] stroke-[1.5]" />
            </Link>

            <Link
              to="/admin"
              className="hidden p-1 text-obsidian transition-colors hover:text-stone md:block"
              aria-label="Admin console"
              title="Admin Console"
            >
              <ShieldCheck className="h-[18px] w-[18px] stroke-[1.5]" />
            </Link>

            <button
              onClick={openCart}
              className="relative flex items-center gap-1.5 p-1 text-obsidian transition-colors hover:text-stone"
              aria-label={`Shopping bag with ${itemCount} items`}
            >
              <ShoppingBag className="h-[18px] w-[18px] stroke-[1.5]" />
              <span className="text-[11px] font-medium tracking-[0.06em]">{itemCount}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Live Search Overlay */}
      <AnimatePresence>
        {searchOpen && (
          <div className="fixed inset-0 z-50">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSearchOpen(false)}
              className="absolute inset-0 bg-obsidian/50 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: -40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -30, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 border-b border-sand bg-ivory shadow-2xl"
            >
              <div className="container-editorial py-7">
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-4 border-b border-obsidian pb-3">
                  <Search className="h-5 w-5 text-stone shrink-0" />
                  <input
                    autoFocus
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search coats, cashmere, tailoring, silk..."
                    className="w-full bg-transparent font-serif text-2xl text-obsidian placeholder:text-stone-light focus:outline-none sm:text-3xl"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    className="p-2 text-obsidian hover:text-stone"
                    aria-label="Close search"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </form>

                <div className="mt-6">
                  <p className="eyebrow mb-4">
                    {query.trim() ? `Results (${filtered.length})` : 'Curated Pieces'}
                  </p>
                  {filtered.length === 0 ? (
                    <p className="py-6 text-sm text-stone">No pieces match “{query}”. Try “wool”, “tote”, or “knit”.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      {filtered.slice(0, 4).map((product) => (
                        <Link
                          key={product.id}
                          to={`/product/${product.slug}`}
                          onClick={() => setSearchOpen(false)}
                          className="group space-y-2"
                        >
                          <div className="aspect-[3/4] overflow-hidden bg-sand-pale">
                            <img
                              src={product.images[0]?.url}
                              alt={product.name}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          </div>
                          <p className="font-serif text-base text-obsidian">{product.name}</p>
                          <p className="text-xs text-stone">{formatCurrency(product.price)}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-obsidian/55"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex h-full w-[85vw] max-w-sm flex-col bg-ivory p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-sand pb-5">
                <LykheLogo variant="horizontal" size="sm" />
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1 text-obsidian"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="mt-8 flex flex-1 flex-col gap-5">
                {NAV_LINKS.map((link) => (
                  <button
                    key={link.label}
                    onClick={() => handleNavClick(link.to)}
                    className="flex items-center justify-between border-b border-sand-light pb-3 text-left font-serif text-2xl text-obsidian"
                  >
                    <span>{link.label}</span>
                    <span className="text-xs text-stone">→</span>
                  </button>
                ))}
              </nav>

              <div className="space-y-3 border-t border-sand pt-6 text-xs uppercase tracking-[0.18em]">
                <Link to="/account" className="flex items-center gap-3 py-1 text-obsidian">
                  <User className="h-4 w-4" />
                  {user ? user.fullName || 'Account' : 'Sign In / Register'}
                </Link>
                <Link to="/account?tab=wishlist" className="flex items-center gap-3 py-1 text-obsidian">
                  <Heart className="h-4 w-4" />
                  Saved Wishlist ({wishlistIds.length})
                </Link>
                <Link to="/admin" className="flex items-center gap-3 py-1 text-stone">
                  <ShieldCheck className="h-4 w-4" />
                  Admin Console
                </Link>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
