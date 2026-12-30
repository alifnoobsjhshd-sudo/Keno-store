import { useState, type FormEvent } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { FREE_SHIPPING_THRESHOLD, type CartItem } from '../data/catalog';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'card'>('cod');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [orderTotal, setOrderTotal] = useState(0);

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const remainingForFreeShip = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : 9;
  const total = subtotal + shipping;
  const progressPct = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);

  const handleClose = () => {
    onClose();
    if (step === 'confirmed') {
      window.setTimeout(() => setStep('bag'), 250);
    }
  };

  const handlePlaceOrder = (e: FormEvent) => {
    e.preventDefault();
    const id = `KN-${Math.floor(1000 + Math.random() * 9000)}`;
    setOrderNumber(id);
    setOrderTotal(total);
    onClearCart();
    setStep('confirmed');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#18181b]/35 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
    >
      <button
        type="button"
        className="flex-1 cursor-default"
        onClick={handleClose}
        aria-label="Close shopping bag backdrop"
      />
      <aside className="animate-slide-right flex h-full w-full max-w-[440px] flex-col bg-[#fff9fb] shadow-2xl border-l border-[#f5d0e1]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f5d0e1] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#e11d74]" />
            <h2 className="font-display text-lg font-extrabold text-[#18181b]">
              {step === 'bag'
                ? 'Your Bag'
                : step === 'checkout'
                ? 'Express Checkout'
                : 'Order Confirmed'}
            </h2>
            {step === 'bag' && items.length > 0 && (
              <span className="text-xs font-semibold text-[#71717a] tabular-nums">
                ({items.reduce((a, b) => a + b.quantity, 0)})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="btn-smooth flex h-9 w-9 items-center justify-center rounded-xl text-[#52525b] hover:bg-[#fce7f3] hover:text-[#e11d74]"
            aria-label="Close shopping bag"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Free shipping indicator */}
        {step === 'bag' && items.length > 0 && (
          <div className="border-b border-[#f5d0e1]/70 bg-white px-6 py-3">
            <p className="text-xs font-medium text-[#52525b]">
              {remainingForFreeShip > 0 ? (
                <>
                  Add <strong className="text-[#e11d74] tabular-nums">${remainingForFreeShip}</strong>{' '}
                  more for complimentary express shipping.
                </>
              ) : (
                <span className="font-semibold text-[#18181b]">
                  Complimentary express shipping unlocked.
                </span>
              )}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#fce7f3]">
              <div
                className="h-full rounded-full bg-[#e11d74] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'confirmed' ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <CheckCircle2 className="h-14 w-14 text-[#e11d74]" />
              <h3 className="font-display mt-4 text-2xl font-extrabold text-[#18181b]">
                Order #{orderNumber} Confirmed
              </h3>
              <p className="mt-2 max-w-[300px] text-sm text-[#52525b]">
                Thank you{customerName ? `, ${customerName}` : ''}. Your Keno Store pieces are being
                prepared for dispatch.
              </p>
              <div className="mt-6 w-full rounded-2xl border border-[#f5d0e1] bg-white p-4 text-left text-sm">
                <div className="flex justify-between py-1">
                  <span className="text-[#71717a]">Payment</span>
                  <span className="font-semibold text-[#18181b]">
                    {paymentMethod === 'cod' ? 'Cash on Delivery' : 'Card Payment'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#71717a]">Total Paid</span>
                  <span className="font-bold text-[#e11d74] tabular-nums">${orderTotal}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="btn-smooth mt-7 h-11 w-full rounded-xl bg-[#18181b] text-xs font-bold uppercase tracking-[0.14em] text-white hover:bg-[#e11d74]"
              >
                Continue Shopping
              </button>
            </div>
          ) : step === 'checkout' ? (
            <form id="keno-checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#71717a]">
                  Payment Method
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cod')}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors ${
                      paymentMethod === 'cod'
                        ? 'border-[#e11d74] bg-[#fce7f3] text-[#18181b]'
                        : 'border-[#f5d0e1] bg-white text-[#52525b]'
                    }`}
                  >
                    Cash on Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors ${
                      paymentMethod === 'card'
                        ? 'border-[#e11d74] bg-[#fce7f3] text-[#18181b]'
                        : 'border-[#f5d0e1] bg-white text-[#52525b]'
                    }`}
                  >
                    Credit / Debit Card
                  </button>
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[#3f3f46]">Full Name</span>
                <input
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#f5d0e1] bg-white px-3.5 text-sm text-[#18181b] focus:border-[#e11d74] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[#3f3f46]">Phone Number</span>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 234-5678"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#f5d0e1] bg-white px-3.5 text-sm text-[#18181b] focus:border-[#e11d74] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-[#3f3f46]">Delivery Address</span>
                <textarea
                  required
                  rows={3}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Apartment, City, Postal Code"
                  className="mt-1.5 w-full rounded-xl border border-[#f5d0e1] bg-white p-3.5 text-sm text-[#18181b] focus:border-[#e11d74] focus:outline-none"
                />
              </label>
            </form>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <ShoppingBag className="h-10 w-10 text-[#e11d74]/45" />
              <p className="font-display mt-4 text-lg font-bold text-[#18181b]">
                Your bag is empty
              </p>
              <p className="mt-1 max-w-[240px] text-sm text-[#71717a]">
                Select a color in our 3D studio or browse the collection to add pieces.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="btn-smooth mt-6 rounded-xl bg-[#18181b] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-white hover:bg-[#e11d74]"
              >
                Explore Apparel
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {items.map((item) => (
                <li
                  key={item.key}
                  className="flex gap-3.5 rounded-2xl border border-[#f5d0e1]/80 bg-white p-3"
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
                        <h3 className="truncate text-sm font-semibold text-[#18181b]">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#71717a]">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: item.colorHex }}
                          />
                          <span>{item.colorName}</span>
                          <span>·</span>
                          <span>Size {item.size}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.key)}
                        className="text-[#a1a1aa] transition-colors hover:text-[#e11d74]"
                        aria-label={`Remove ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2 rounded-lg border border-[#f5d0e1] bg-[#fff9fb] p-0.5">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#18181b] hover:bg-[#fce7f3]"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[18px] text-center text-xs font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.key, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#18181b] hover:bg-[#fce7f3]"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="text-sm font-bold text-[#18181b] tabular-nums">
                        ${item.price * item.quantity}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer Actions */}
        {step !== 'confirmed' && items.length > 0 && (
          <div className="border-t border-[#f5d0e1] bg-white px-6 py-5">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#71717a]">
                <span>Subtotal</span>
                <span className="font-medium text-[#18181b] tabular-nums">${subtotal}</span>
              </div>
              <div className="flex justify-between text-[#71717a]">
                <span>Shipping</span>
                <span className="font-medium text-[#18181b] tabular-nums">
                  {shipping === 0 ? 'Free' : `$${shipping}`}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#f5d0e1]/70 pt-2.5 text-base font-bold text-[#18181b]">
                <span>Total</span>
                <span className="text-[#e11d74] tabular-nums">${total}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="btn-smooth mt-4 h-12 w-full rounded-xl bg-[#e11d74] text-xs font-bold uppercase tracking-[0.14em] text-white shadow-[0_12px_24px_-8px_rgba(225,29,116,0.45)] hover:bg-[#c81866]"
              >
                Proceed to Checkout
              </button>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="btn-smooth h-12 rounded-xl border border-[#f5d0e1] bg-white px-4 text-xs font-bold text-[#52525b] hover:text-[#18181b]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="keno-checkout-form"
                  className="btn-smooth h-12 flex-1 rounded-xl bg-[#18181b] text-xs font-bold uppercase tracking-[0.14em] text-white hover:bg-[#e11d74]"
                >
                  Place Order · ${total}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
