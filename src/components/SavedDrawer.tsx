import { Heart, ShoppingBag, Trash2, X } from 'lucide-react';
import type { ProductItem, SizeOption } from '../data/catalog';
import { formatTaka } from '../utils/currency';

interface SavedDrawerProps {
  open: boolean;
  onClose: () => void;
  products: ProductItem[];
  onToggleSave: (id: string) => void;
  onMoveToCart: (product: ProductItem, colorIndex: number, size: SizeOption) => void;
}

export function SavedDrawer({
  open,
  onClose,
  products,
  onToggleSave,
  onMoveToCart,
}: SavedDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#18181b]/35 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Saved Items"
    >
      <button
        type="button"
        className="flex-1 cursor-default"
        onClick={onClose}
        aria-label="Close saved items backdrop"
      />
      <aside className="animate-slide-right flex h-full w-full max-w-[400px] flex-col border-l border-[#f5d0e1] bg-[#fff9fb] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#f5d0e1] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Heart className="h-5 w-5 text-[#e11d74]" />
            <h2 className="font-display text-lg font-extrabold text-[#18181b]">
              Saved Pieces
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-smooth flex h-9 w-9 items-center justify-center rounded-xl text-[#52525b] hover:bg-[#fce7f3] hover:text-[#e11d74]"
            aria-label="Close saved drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {products.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <Heart className="h-10 w-10 text-[#e11d74]/40" />
              <p className="font-display mt-4 text-lg font-bold text-[#18181b]">
                Nothing saved yet
              </p>
              <p className="mt-1 max-w-[230px] text-sm text-[#71717a]">
                Tap the heart icon on any piece to keep it handy for later.
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {products.map((item) => {
                const defaultSize = item.sizes.includes('M') ? 'M' : item.sizes[0];
                return (
                  <li
                    key={item.id}
                    className="flex gap-3.5 rounded-2xl border border-[#f5d0e1] bg-white p-3"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-24 w-20 shrink-0 rounded-xl bg-[#faf3f6] object-cover"
                    />
                    <div className="flex flex-1 flex-col justify-between min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#18181b]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 text-xs font-bold text-[#e11d74] tabular-nums">
                            {formatTaka(item.price)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleSave(item.id)}
                          className="text-[#a1a1aa] hover:text-[#e11d74]"
                          aria-label={`Remove ${item.name} from saved`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onMoveToCart(item, 0, defaultSize)}
                        className="btn-smooth mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#18181b] text-[11px] font-bold uppercase tracking-[0.12em] text-white hover:bg-[#e11d74]"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Add to Bag</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
