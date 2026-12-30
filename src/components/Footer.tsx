import { useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { KENO_LOGO_URL, type NavCategory } from '../data/catalog';

interface FooterProps {
  onSelectCategory: (cat: NavCategory) => void;
}

export function Footer({ onSelectCategory }: FooterProps) {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
  };

  const handleJump = (cat: NavCategory) => {
    onSelectCategory(cat);
    const el = document.getElementById(cat === 'Home' ? 'hero' : 'collection');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <footer className="border-t border-[#f5d0e1] bg-white">
      <div className="mx-auto grid max-w-[1380px] grid-cols-1 gap-10 px-4 py-14 sm:px-6 md:grid-cols-12 lg:px-10">
        <div className="md:col-span-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2]">
              <img
                src={KENO_LOGO_URL}
                alt="Keno Store Logo"
                referrerPolicy="no-referrer"
                className="h-9 w-9 object-contain mix-blend-multiply"
              />
            </span>
            <span className="font-display text-xl font-extrabold text-[#18181b]">
              Keno Store<span className="text-[#e11d74]">.</span>
            </span>
          </div>
          <p className="mt-4 max-w-[360px] text-sm leading-relaxed text-[#52525b]">
            Heavyweight organic cotton apparel designed with soft blush palettes, clean architectural
            drape, and interactive 3D studio previews.
          </p>
        </div>

        <div className="md:col-span-3">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#18181b]">
            Collections
          </p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#52525b]">
            {(['Home', 'Men', 'Women', 'Kids', 'Sale'] as NavCategory[]).map((cat) => (
              <li key={cat}>
                <button
                  type="button"
                  onClick={() => handleJump(cat)}
                  className="transition-colors hover:text-[#e11d74]"
                >
                  {cat === 'Home' ? '3D Studio Hero' : cat}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-4">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#18181b]">
            Drop Alerts
          </p>
          <p className="mt-3 text-sm text-[#52525b]">
            Get early access to limited rose pigment dye runs and seasonal releases.
          </p>
          {subscribed ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#f5d0e1] bg-[#fff5f9] px-4 py-3 text-sm font-semibold text-[#e11d74]">
              <Check className="h-4 w-4" />
              <span>You&rsquo;re on the Keno early-access list.</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="h-11 flex-1 rounded-xl border border-[#f5d0e1] bg-[#fff9fb] px-3.5 text-sm text-[#18181b] placeholder-[#71717a] focus:border-[#e11d74] focus:outline-none"
              />
              <button
                type="submit"
                className="btn-smooth flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#18181b] text-white hover:bg-[#e11d74]"
                aria-label="Subscribe to drop alerts"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="border-t border-[#f5d0e1]/70">
        <div className="mx-auto flex max-w-[1380px] flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#71717a] sm:flex-row sm:px-6 lg:px-10">
          <p>&copy; {new Date().getFullYear()} Keno Store. All rights reserved.</p>
          <p>Complimentary express shipping on orders over $120</p>
        </div>
      </div>
    </footer>
  );
}
