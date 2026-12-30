import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import { fetchMyOrders, placeOrder } from '../services/storeApi';
import type {
  CustomerUser,
  DeliveryArea,
  OrderItem,
  OrderStatus,
  StoreOrder,
} from '../types/store';

interface CartOrdersPageProps {
  user: CustomerUser;
  items: OrderItem[];
  initialTab?: 'cart' | 'orders';
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  onBackToStore: () => void;
  onSignOut: () => void;
}

const DELIVERY_FEES: Record<DeliveryArea, number> = {
  inside_dhaka: 2,
  outside_dhaka: 4,
};

function formatPrice(value: number): string {
  return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

function getStatusBadge(status: OrderStatus) {
  switch (status) {
    case 'confirmed':
      return {
        label: 'Confirmed',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
        Icon: CheckCircle2,
      };
    case 'completed':
      return {
        label: 'Completed',
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        Icon: Package,
      };
    case 'cancelled':
      return {
        label: 'Cancelled',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
        Icon: XCircle,
      };
    default:
      return {
        label: 'Pending',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
        Icon: Clock,
      };
  }
}

export function CartOrdersPage({
  user,
  items,
  initialTab = 'cart',
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onBackToStore,
  onSignOut,
}: CartOrdersPageProps) {
  const [activeTab, setActiveTab] = useState<'cart' | 'orders'>(initialTab);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Checkout form state
  const [customerName, setCustomerName] = useState(user.name);
  const [customerEmail, setCustomerEmail] = useState(user.email);
  const [phone, setPhone] = useState('');
  const [deliveryArea, setDeliveryArea] = useState<DeliveryArea>('inside_dhaka');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);

  useEffect(() => {
    setCustomerName((prev) => prev || user.name);
    setCustomerEmail((prev) => prev || user.email);
  }, [user]);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const list = await fetchMyOrders();
      setOrders(list);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Could not load your orders.');
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const deliveryFee = items.length > 0 ? DELIVERY_FEES[deliveryArea] : 0;
  const total = subtotal + deliveryFee;

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (items.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }
    if (customerName.trim().length < 2) {
      setCheckoutError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail.trim())) {
      setCheckoutError('Please enter a valid email address for order verification.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setCheckoutError('Please enter a valid phone number.');
      return;
    }
    if (deliveryAddress.trim().length < 6) {
      setCheckoutError('Please enter your complete delivery address.');
      return;
    }

    setPlacingOrder(true);
    try {
      const created = await placeOrder({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        phone: phone.trim(),
        deliveryArea,
        deliveryAddress: deliveryAddress.trim(),
        notes: notes.trim(),
        items,
      });
      setConfirmedOrder(created);
      setOrders((prev) => [created, ...prev]);
      setNotes('');
      onClearCart();
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Could not place your order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fff5fa] via-[#fdfdff] to-[#e9f2ff] text-[#18181b]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/85 bg-white/80 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="group glass-btn glass-btn-blue-liquid inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold uppercase tracking-[0.12em]"
            >
              <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5" />
              <span className="hidden sm:inline">Store</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#fdeaf2]">
                <img
                  src={KENO_LOGO_URL}
                  alt="KenoStores"
                  className="h-6 w-6 object-contain mix-blend-multiply"
                />
              </span>
              <span className="truncate font-display text-sm font-extrabold sm:text-base">
                Cart &amp; Orders
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white/90 px-3 py-1.5 sm:flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563eb] text-[11px] font-bold text-white uppercase">
                {user.name.slice(0, 1)}
              </span>
              <span className="max-w-[140px] truncate text-xs font-semibold text-[#334155]">
                {user.name}
              </span>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="group glass-btn glass-btn-day inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold uppercase tracking-[0.12em]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-7 sm:px-8 sm:py-10">
        {/* Tabs: Cart & Orders */}
        <div className="mb-7 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('cart')}
            className={`glass-btn flex h-12 items-center gap-2.5 rounded-2xl px-6 text-xs font-bold uppercase tracking-[0.14em] ${
              activeTab === 'cart'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Cart</span>
            <span className="text-[11px] opacity-80 tabular-nums">
              {items.reduce((sum, i) => sum + i.quantity, 0)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('orders');
              void loadOrders();
            }}
            className={`glass-btn flex h-12 items-center gap-2.5 rounded-2xl px-6 text-xs font-bold uppercase tracking-[0.14em] ${
              activeTab === 'orders'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Orders</span>
            <span className="text-[11px] opacity-80 tabular-nums">{orders.length}</span>
          </button>
        </div>

        {/* --- CART TAB --- */}
        {activeTab === 'cart' && (
          <>
            {confirmedOrder && (
              <div className="animate-scale-in mb-7 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="font-display text-xl font-extrabold text-[#18181b]">
                        Order Placed — {confirmedOrder.orderNumber}
                      </h2>
                      <p className="mt-1 text-sm text-[#475569]">
                        Your order is saved with status <strong>Pending</strong>. Once our
                        admin confirms it, you&apos;ll see the update in your Orders tab.
                      </p>
                      <div className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs font-medium text-[#334155]">
                        <Mail className="h-3.5 w-3.5 text-[#2563eb]" />
                        <span>
                          {confirmedOrder.emailSentCustomer && confirmedOrder.emailSentStore
                            ? `Verification sent to ${confirmedOrder.customerEmail} & notified store.`
                            : confirmedOrder.emailSentCustomer
                            ? `Verification sent to ${confirmedOrder.customerEmail}.`
                            : 'Order saved! Email notifications require SMTP_USER & SMTP_PASS in server settings.'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedOrder(null);
                        setActiveTab('orders');
                      }}
                      className="glass-btn glass-btn-blue-liquid-active h-10 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.12em]"
                    >
                      View Orders
                    </button>
                  </div>
                </div>
              </div>
            )}

            {items.length === 0 ? (
              <div className="rounded-3xl border border-white/90 bg-white/80 px-6 py-16 text-center shadow-sm backdrop-blur-xl">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eff6ff] text-[#2563eb]">
                  <ShoppingBag className="h-6 w-6" />
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#18181b]">
                  Your cart is empty
                </h2>
                <p className="mt-1.5 text-sm text-[#64748b]">
                  Browse the collection and tap + on any product to add it here.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={onBackToStore}
                    className="glass-btn glass-btn-blue-liquid-active h-11 rounded-2xl px-6 text-xs font-bold uppercase tracking-[0.14em]"
                  >
                    Shop Products
                  </button>
                  {orders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="glass-btn glass-btn-blue-liquid h-11 rounded-2xl px-6 text-xs font-bold uppercase tracking-[0.14em]"
                    >
                      Track My Orders ({orders.length})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left: Cart Items */}
                <div className="space-y-3 lg:col-span-7">
                  {items.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center gap-4 rounded-2xl border border-[#e2e8f0] bg-white/95 p-3.5 shadow-sm sm:p-4"
                    >
                      <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-[#f1f5f9]">
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-display text-sm font-bold text-[#18181b] sm:text-base">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#64748b]">
                          Size: <span className="font-semibold text-[#334155]">{item.size}</span>
                        </p>
                        <p className="font-display mt-1.5 text-sm font-extrabold text-[#1d4ed8] tabular-nums">
                          {formatPrice(item.price * item.quantity)}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.key)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>

                        <div className="flex items-center gap-1 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-0.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, -1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#1e3a8a] hover:bg-[#dbeafe]"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-[24px] text-center text-xs font-bold tabular-nums text-[#18181b]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#1e3a8a] hover:bg-[#dbeafe]"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Right: Delivery & Place Order Form */}
                <form
                  onSubmit={handleSubmitOrder}
                  noValidate
                  className="rounded-3xl border border-white/90 bg-white/90 p-5 shadow-[0_20px_50px_-24px_rgba(37,99,235,0.2)] backdrop-blur-xl sm:p-6 lg:col-span-5"
                >
                  <h2 className="font-display text-xl font-extrabold text-[#18181b]">
                    Delivery Details
                  </h2>
                  <p className="mt-1 text-xs text-[#64748b]">
                    A verification email will be sent to your email once you place the order.
                  </p>

                  <div className="mt-5 space-y-3.5">
                    <div>
                      <label
                        htmlFor="ord-name"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Full Name *
                      </label>
                      <input
                        id="ord-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="Recipient name"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ord-email"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Verification Email *
                      </label>
                      <input
                        id="ord-email"
                        type="email"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="you@example.com"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ord-phone"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Phone Number *
                      </label>
                      <input
                        id="ord-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="01XXXXXXXXX"
                      />
                    </div>

                    <div>
                      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]">
                        Delivery Area *
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setDeliveryArea('inside_dhaka')}
                          className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                            deliveryArea === 'inside_dhaka'
                              ? 'border-[#2563eb] bg-[#eff6ff] text-[#1e3a8a]'
                              : 'border-[#e2e8f0] bg-white text-[#475569] hover:border-[#bfdbfe]'
                          }`}
                        >
                          <span className="block font-bold">Inside Dhaka</span>
                          <span className="text-[11px] opacity-80">+$2 advance fee</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeliveryArea('outside_dhaka')}
                          className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                            deliveryArea === 'outside_dhaka'
                              ? 'border-[#2563eb] bg-[#eff6ff] text-[#1e3a8a]'
                              : 'border-[#e2e8f0] bg-white text-[#475569] hover:border-[#bfdbfe]'
                          }`}
                        >
                          <span className="block font-bold">Outside Dhaka</span>
                          <span className="text-[11px] opacity-80">+$4 advance fee</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ord-address"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Delivery Address *
                      </label>
                      <textarea
                        id="ord-address"
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="House, road, area, city"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ord-notes"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Notes (optional)
                      </label>
                      <input
                        id="ord-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#e2e8f0] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="Any size or delivery instructions"
                      />
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="mt-5 space-y-2 border-t border-[#e2e8f0] pt-4 text-sm">
                    <div className="flex justify-between text-[#475569]">
                      <span>Subtotal</span>
                      <span className="font-semibold tabular-nums text-[#18181b]">
                        {formatPrice(subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#475569]">
                      <span>Advance Delivery Fee</span>
                      <span className="font-semibold tabular-nums text-[#18181b]">
                        {formatPrice(deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[#e2e8f0] pt-2.5 text-base font-extrabold text-[#18181b]">
                      <span>Total</span>
                      <span className="font-display text-[#1d4ed8] tabular-nums">
                        {formatPrice(total)}
                      </span>
                    </div>
                  </div>

                  {checkoutError && (
                    <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                      {checkoutError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={placingOrder}
                    className="glass-btn glass-btn-blue-liquid-active mt-5 flex h-12 w-full items-center justify-center rounded-2xl text-xs font-bold uppercase tracking-[0.14em] disabled:opacity-60"
                  >
                    {placingOrder ? 'Placing Order...' : `Place Order · ${formatPrice(total)}`}
                  </button>
                </form>
              </div>
            )}
          </>
        )}

        {/* --- ORDERS TAB --- */}
        {activeTab === 'orders' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#18181b]">
                  Your Orders
                </h2>
                <p className="text-sm text-[#64748b]">
                  Live status updates set by KenoStores admin appear here.
                </p>
              </div>
              <button
                type="button"
                onClick={loadOrders}
                disabled={ordersLoading}
                className="glass-btn glass-btn-blue-liquid inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {ordersError && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                {ordersError}
              </div>
            )}

            {ordersLoading && orders.length === 0 ? (
              <div className="flex justify-center py-16">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-3xl border border-white/90 bg-white/80 px-6 py-16 text-center shadow-sm">
                <p className="font-display text-lg font-bold text-[#18181b]">
                  No orders yet
                </p>
                <p className="mt-1 text-sm text-[#64748b]">
                  Once you place an order from your cart, it will appear here with live status.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const badge = getStatusBadge(order.status);
                  const StatusIcon = badge.Icon;
                  return (
                    <article
                      key={order.id}
                      className="rounded-3xl border border-[#e2e8f0] bg-white/95 p-5 shadow-sm sm:p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e8f0] pb-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="font-display text-lg font-extrabold text-[#18181b]">
                              {order.orderNumber}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] ${badge.className}`}
                            >
                              <StatusIcon className="h-3.5 w-3.5" />
                              {badge.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#64748b]">
                            Placed {new Date(order.createdAt).toLocaleString()} ·{' '}
                            {order.deliveryArea === 'inside_dhaka'
                              ? 'Inside Dhaka'
                              : 'Outside Dhaka'}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#64748b]">
                            Total
                          </p>
                          <p className="font-display text-xl font-extrabold text-[#1d4ed8] tabular-nums">
                            {formatPrice(order.total)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        {order.items.map((item) => (
                          <div
                            key={`${order.id}-${item.key}`}
                            className="flex items-center justify-between gap-3"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <img
                                src={item.image}
                                alt={item.name}
                                className="h-12 w-10 shrink-0 rounded-lg bg-[#f1f5f9] object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[#18181b]">
                                  {item.name}
                                </p>
                                <p className="text-xs text-[#64748b]">
                                  Size {item.size} · Qty {item.quantity}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 text-sm font-bold text-[#334155] tabular-nums">
                              {formatPrice(item.price * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-4 rounded-xl bg-[#f8fafc] px-3.5 py-2.5 text-xs text-[#475569]">
                        <span className="font-semibold text-[#18181b]">Deliver to:</span>{' '}
                        {order.customerName} ({order.phone}) — {order.deliveryAddress}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
