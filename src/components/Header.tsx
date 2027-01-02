import { useState, useRef, useEffect } from 'react';
import { Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import type { HeaderNavKey } from '../data/terms';
import type { CustomerUser } from '../types/store';

export type HeroThemeMode = 'night' | 'day';

interface HeaderProps {
  themeMode: HeroThemeMode;
  activeNav: HeaderNavKey;
  onSelectNav: (nav: HeaderNavKey) => void;
  cartCount: number;
  cartBump?: boolean;
  savedCount: number;
  currentUser: CustomerUser | null;
  onOpenAccount: () => void;
  onOpenCart: () => void;
  onOpenSaved: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const NAV_ITEMS: { key: HeaderNavKey; label: string }[] = [
  { key: 'hero', label: 'Hero' },
  { key: 'preview', label: 'Preview' },
  { key: 'products', label: 'Products' },
  { key: 'terms', label: 'Terms & Conditions' },
  { key: 'contact', label: 'Contact Us' },
];

export function Header({
  themeMode,
  activeNav,
  onSelectNav,
  cartCount,
  cartBump = false,
  savedCount,
  currentUser,
  onOpenAccount,
  onOpenCart,
  onOpenSaved,
  searchQuery,
  onSearchChange,
}: HeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isNight = themeMode === 'night';

  useEffect(() => {
    if (searchOpen) {
      inputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleNavClick = (key: HeaderNavKey) => {
    onSelectNav(key);
    setMobileMenuOpen(false);
  };

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-2.5 pt-2.5 sm:px-6 sm:pt-4 lg:px-8">
      <div
        className={`mx-auto flex h-13 max-w-[1440px] items-center justify-between gap-2 rounded-2xl px-3 transition-all duration-500 sm:h-16 sm:gap-4 sm:px-6 lg:gap-8 ${
          isNight ? 'liquid-glass-nav-night' : 'liquid-glass-nav-day'
        }`}
      >
        {/* Zone 1: Brand lockup with Keno logo */}
        <button
          type="button"
          onClick={() => handleNavClick('hero')}
          className="group relative z-10 flex shrink-0 items-center gap-2 rounded-xl px-0.5 py-0.5 transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] whitespace-nowrap sm:gap-2.5 sm:px-1"
          aria-label="Keno Store Home"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] transition-transform duration-300 group-hover:rotate-[-4deg] group-hover:scale-105 sm:h-9 sm:w-9">
            <img
              src={KENO_LOGO_URL}
              alt="Keno Store Logo"
              referrerPolicy="no-referrer"
              className="h-7 w-7 object-contain mix-blend-multiply sm:h-8 sm:w-8"
            />
          </span>
          <span
            className={`font-display text-base font-extrabold tracking-tight transition-colors duration-300 sm:text-xl whitespace-nowrap ${
              isNight ? 'text-white' : 'text-[#18181b]'
            }`}
          >
            Keno<span className="text-[#ec4899]">.</span>
          </span>
        </button>

        {/* Zone 2: Clean single-line custom navigation links */}
        <nav
          className="relative z-10 hidden items-center gap-5 lg:flex xl:gap-7"
          aria-label="Primary Navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`group relative py-1.5 text-[12px] font-semibold tracking-[0.04em] transition-colors duration-200 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] rounded-sm ${
                  isNight
                    ? isActive
                      ? 'text-white'
                      : 'text-white/75 hover:text-white'
                    : isActive
                    ? 'text-[#18181b]'
                    : 'text-[#3f3f46] hover:text-[#e11d74]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#ec4899] transition-transform duration-200 origin-center ${
                    isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-75'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Liquid Glass Action Buttons */}
        <div className="relative z-10 flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            className={`group glass-btn flex h-9 w-9 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] sm:h-10 sm:w-10 ${
              searchOpen
                ? 'glass-btn-rose'
                : isNight
                ? 'glass-btn-night'
                : 'glass-btn-day'
            }`}
            aria-label={searchOpen ? 'Close search' : 'Search products'}
          >
            {searchOpen ? (
              <X className="h-4 w-4 group-hover:rotate-90 sm:h-[17px] sm:w-[17px]" />
            ) : (
              <Search className="h-4 w-4 group-hover:scale-110 group-hover:rotate-[-8deg] sm:h-[17px] sm:w-[17px]" />
            )}
          </button>

          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={onOpenSaved}
              className={`group glass-btn flex h-10 w-10 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] ${
                isNight ? 'glass-btn-night' : 'glass-btn-day'
              }`}
              aria-label={`Saved items (${savedCount})`}
            >
              <Heart className="h-[17px] w-[17px] group-hover:scale-115 group-hover:text-[#ec4899]" />
            </button>
            {savedCount > 0 && (
              <span className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#e11d74] px-1 text-[10px] font-bold leading-none text-white shadow-sm ring-1 ring-white/80 tabular-nums">
                {savedCount}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenAccount}
            className={`group glass-btn flex h-9 w-9 items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] sm:h-10 sm:w-10 ${
              isNight ? 'glass-btn-night' : 'glass-btn-day'
            }`}
            aria-label={currentUser ? `Account: ${currentUser.name}` : 'Sign in'}
            title={currentUser ? `${currentUser.name} (Orders)` : 'Sign in'}
          >
            {currentUser ? (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563eb] text-[11px] font-bold uppercase text-white">
                {currentUser.name.slice(0, 1)}
              </span>
            ) : (
              <User className="h-4 w-4 group-hover:scale-110 sm:h-[17px] sm:w-[17px]" />
            )}
          </button>

          <button
            type="button"
            data-cart-target="true"
            onClick={onOpenCart}
            className={`group glass-btn glass-btn-rose relative flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap shrink-0 sm:h-10 sm:gap-2 sm:px-3.5 ${
              cartBump ? 'cart-bump' : ''
            }`}
            aria-label={`Shopping bag with ${cartCount} items`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0 group-hover:-translate-y-0.5 group-hover:scale-110" />
            <span className="tabular-nums">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className={`group glass-btn flex h-9 w-9 items-center justify-center rounded-xl lg:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ec4899] sm:h-10 sm:w-10 ${
              isNight ? 'glass-btn-night' : 'glass-btn-day'
            }`}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <X className="h-[18px] w-[18px] group-hover:rotate-90 sm:h-5 sm:w-5" />
            ) : (
              <Menu className="h-[18px] w-[18px] group-hover:scale-110 sm:h-5 sm:w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable liquid glass search panel */}
      {searchOpen && (
        <div
          className={`animate-scale-in mx-auto mt-2.5 max-w-[1440px] rounded-2xl px-4 py-3 sm:px-6 ${
            isNight ? 'liquid-glass-panel-night' : 'liquid-glass-panel-day'
          }`}
        >
          <div className="flex items-center gap-3">
            <Search className="h-4 w-4 shrink-0 text-[#ec4899]" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search products..."
              className={`w-full bg-transparent text-sm focus:outline-none ${
                isNight
                  ? 'text-white placeholder-white/60'
                  : 'text-[#18181b] placeholder-[#52525b]'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="shrink-0 text-xs font-semibold text-[#ec4899] hover:underline whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile & tablet slide-down nav */}
      {mobileMenuOpen && (
        <nav
          className={`animate-scale-in mx-auto mt-2.5 flex flex-col gap-1.5 rounded-2xl p-3 lg:hidden ${
            isNight ? 'liquid-glass-panel-night' : 'liquid-glass-panel-day'
          }`}
          aria-label="Mobile Navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`glass-btn flex h-11 items-center justify-between rounded-xl px-4 text-sm font-semibold ${
                  isActive
                    ? 'glass-btn-rose'
                    : isNight
                    ? 'glass-btn-night'
                    : 'glass-btn-day'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              onOpenSaved();
              setMobileMenuOpen(false);
            }}
            className={`glass-btn flex h-11 items-center justify-between rounded-xl px-4 text-sm font-semibold sm:hidden ${
              isNight ? 'glass-btn-night' : 'glass-btn-day'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#ec4899]" />
              Saved Items
            </span>
            <span className="text-xs font-bold opacity-80 tabular-nums">{savedCount}</span>
          </button>
        </nav>
      )}
    </header>
  );
}
