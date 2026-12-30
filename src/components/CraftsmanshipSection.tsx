import { ArrowUpRight } from 'lucide-react';
import { ATELIER_IMAGE_URL } from '../data/catalog';

interface CraftsmanshipSectionProps {
  onExploreDrop: () => void;
}

export function CraftsmanshipSection({ onExploreDrop }: CraftsmanshipSectionProps) {
  return (
    <section
      id="craft"
      className="mx-auto w-full max-w-[1380px] px-4 pb-20 sm:px-6 sm:pb-28 lg:px-10"
    >
      <div className="grid grid-cols-1 items-stretch gap-8 overflow-hidden rounded-3xl border border-[#f5d0e1] bg-white lg:grid-cols-12">
        {/* Studio macro cotton photography */}
        <div className="relative min-h-[280px] overflow-hidden bg-[#faf1f5] lg:col-span-6 lg:min-h-[440px]">
          <img
            src={ATELIER_IMAGE_URL}
            alt="Layered white, blush pink, and dusty rose heavyweight organic cotton jersey fabrics with twin-needle stitching"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
        </div>

        {/* Calm editorial craftsmanship copy */}
        <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-6 lg:p-12">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#e11d74]">
              Fabric &amp; Construction
            </p>
            <h2 className="font-display mt-3 text-[clamp(1.75rem,3vw,2.6rem)] font-extrabold leading-[1.08] tracking-tight text-[#18181b] text-balance">
              Tailored weight that softens with every wear.
            </h2>
            <p className="mt-4 max-w-[52ch] text-[15px] leading-relaxed text-[#52525b]">
              Every Keno essential starts with long-staple organic cotton spun to a structured
              280gsm jersey. Garment-dyed in small pearl and blush batches, pre-shrunk for
              consistent drape, and reinforced with dense 2.8cm ribbed collars and double-needle
              hems.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4 border-t border-[#f5d0e1] pt-6">
            <div>
              <p className="font-display text-2xl font-extrabold text-[#18181b] tabular-nums sm:text-3xl">
                280g
              </p>
              <p className="mt-1 text-xs font-medium text-[#71717a]">
                Combed jersey weight
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-extrabold text-[#18181b] tabular-nums sm:text-3xl">
                100%
              </p>
              <p className="mt-1 text-xs font-medium text-[#71717a]">
                Organic cotton shell
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-extrabold text-[#e11d74] tabular-nums sm:text-3xl">
                360°
              </p>
              <p className="mt-1 text-xs font-medium text-[#71717a]">
                Interactive fit preview
              </p>
            </div>
          </div>

          <div className="mt-8">
            <button
              type="button"
              onClick={onExploreDrop}
              className="btn-smooth inline-flex h-11 items-center gap-2 rounded-xl bg-[#18181b] px-6 text-xs font-bold uppercase tracking-[0.14em] text-white hover:bg-[#e11d74] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d74]"
            >
              <span>Inspect in 3D Studio</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
