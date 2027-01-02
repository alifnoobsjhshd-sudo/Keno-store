import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  LogOut,
  Mail,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import { BD_DISTRICTS_BY_DIVISION, BD_DIVISIONS } from '../data/bangladesh';
import { fetchMyOrders, placeOrder } from '../services/storeApi';
import { formatTaka } from '../utils/currency';
import type {
  CustomerUser,
  OrderItem,
  OrderStatus,
  ProductColorVariant,
  StoreOrder,
  StoreProduct,
} from '../types/store';

interface CartOrdersPageProps {
  user: CustomerUser;
  items: OrderItem[];
  products: StoreProduct[];
  initialTab?: 'cart' | 'orders';
  onUpdateQty: (key: string, delta: number) => void;
  onUpdateVariation: (
    oldKey: string,
    patch: {
      size?: string;
      colorName?: string;
      colorHex?: string;
      image?: string;
    }
  ) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  onBackToStore: () => void;
  onSignOut: () => void;
}

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL'];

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

function resolveItemCoverImage(
  item: OrderItem,
  product: StoreProduct | undefined
): string {
  if (product) {
    const variants = Array.isArray(product.colorVariants)
      ? product.colorVariants
      : [];
    const matched = variants.find(
      (v) => v.name.toLowerCase() === (item.colorName || '').toLowerCase()
    );
    if (matched?.imageUrl) return matched.imageUrl;
    if (item.image) return item.image;
    if (product.coverImage) return product.coverImage;
  }
  return item.image;
}

export function CartOrdersPage({
  user,
  items,
  products,
  initialTab = 'cart',
  onUpdateQty,
  onUpdateVariation,
  onRemoveItem,
  onClearCart,
  onBackToStore,
  onSignOut,
}: CartOrdersPageProps) {
  const [activeTab, setActiveTab] = useState<'cart' | 'orders'>(initialTab);
  const [expandedEditorKey, setExpandedEditorKey] = useState<string | null>(null);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Bangladesh Checkout form state
  const [customerName, setCustomerName] = useState(user.name);
  const [customerEmail, setCustomerEmail] = useState(user.email);
  const [phone, setPhone] = useState('');
  const [division, setDivision] = useState<string>('Dhaka');
  const [district, setDistrict] = useState<string>('Dhaka');
  const [upazila, setUpazila] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [postcode, setPostcode] = useState('');
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);

  const productMap = useMemo(() => {
    const map = new Map<string, StoreProduct>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  useEffect(() => {
    setCustomerName((prev) => prev || user.name);
    setCustomerEmail((prev) => prev || user.email);
  }, [user]);

  const districtOptions =
    BD_DISTRICTS_BY_DIVISION[division as keyof typeof BD_DISTRICTS_BY_DIVISION] ??
    [];

  const handleDivisionChange = (nextDivision: string) => {
    setDivision(nextDivision);
    const nextDistricts =
      BD_DISTRICTS_BY_DIVISION[
        nextDivision as keyof typeof BD_DISTRICTS_BY_DIVISION
      ] ?? [];
    setDistrict(nextDistricts[0] ?? '');
  };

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

  // Resolve cart items with live admin variation images before display/checkout
  const resolvedItems = useMemo(
    () =>
      items.map((item) => {
        const product = productMap.get(item.productId);
        const liveImage = resolveItemCoverImage(item, product);
        return {
          ...item,
          image: liveImage,
        };
      }),
    [items, productMap]
  );

  const total = resolvedItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const handleSelectVariantColor = (
    item: OrderItem,
    product: StoreProduct,
    variant: ProductColorVariant
  ) => {
    const nextImage = variant.imageUrl || product.coverImage || item.image;
    const nextKey = `${item.productId}__${variant.name}__${item.size}`;
    onUpdateVariation(item.key, {
      colorName: variant.name,
      colorHex: variant.hex || '#2563eb',
      image: nextImage,
    });
    if (expandedEditorKey === item.key) {
      setExpandedEditorKey(nextKey);
    }
  };

  const handleSelectVariantSize = (item: OrderItem, nextSize: string) => {
    const nextKey = `${item.productId}__${item.colorName}__${nextSize}`;
    onUpdateVariation(item.key, { size: nextSize });
    if (expandedEditorKey === item.key) {
      setExpandedEditorKey(nextKey);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (resolvedItems.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }
    if (customerName.trim().length < 2) {
      setCheckoutError('Please enter your full name.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setCheckoutError('Please enter a valid mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail.trim())) {
      setCheckoutError('Please enter a valid email address for order verification.');
      return;
    }
    if (!division.trim()) {
      setCheckoutError('Please select your division.');
      return;
    }
    if (!district.trim()) {
      setCheckoutError('Please select your district.');
      return;
    }
    if (upazila.trim().length < 2) {
      setCheckoutError('Please enter your Upazila / Thana.');
      return;
    }
    if (deliveryAddress.trim().length < 5) {
      setCheckoutError('Please enter your full delivery address.');
      return;
    }

    setPlacingOrder(true);
    try {
      const created = await placeOrder({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        phone: phone.trim(),
        division: division.trim(),
        district: district.trim(),
        upazila: upazila.trim(),
        postcode: postcode.trim(),
        deliveryAddress: deliveryAddress.trim(),
        notes: notes.trim(),
        items: resolvedItems,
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
      <header className="sticky top-0 z-40 border-b border-white/85 bg-white/85 backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onBackToStore}
              className="group glass-btn glass-btn-blue-liquid inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] sm:h-10 sm:gap-1.5 sm:px-3.5 sm:tracking-[0.12em]"
            >
              <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5" />
              <span>Store</span>
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#fdeaf2] sm:flex">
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

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2 rounded-xl border border-[#e2e8f0] bg-white/90 px-3 py-1.5 sm:flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2563eb] text-[11px] font-bold uppercase text-white">
                {user.name.slice(0, 1)}
              </span>
              <span className="max-w-[140px] truncate text-xs font-semibold text-[#334155]">
                {user.name}
              </span>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="group glass-btn glass-btn-day inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[11px] font-bold uppercase tracking-[0.1em] sm:h-10 sm:px-3.5 sm:tracking-[0.12em]"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-3 py-5 sm:px-8 sm:py-10">
        {/* Tabs: Cart & Orders */}
        <div className="mb-5 flex items-center gap-2.5 sm:mb-7 sm:gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('cart')}
            className={`glass-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold uppercase tracking-[0.12em] sm:h-12 sm:flex-initial sm:px-6 sm:tracking-[0.14em] ${
              activeTab === 'cart'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span>Cart</span>
            <span className="text-[11px] opacity-80 tabular-nums">
              {resolvedItems.reduce((sum, i) => sum + i.quantity, 0)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('orders');
              void loadOrders();
            }}
            className={`glass-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold uppercase tracking-[0.12em] sm:h-12 sm:flex-initial sm:px-6 sm:tracking-[0.14em] ${
              activeTab === 'orders'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <Package className="h-4 w-4 shrink-0" />
            <span>Orders</span>
            <span className="text-[11px] opacity-80 tabular-nums">{orders.length}</span>
          </button>
        </div>

        {/* --- CART TAB --- */}
        {activeTab === 'cart' && (
          <>
            {confirmedOrder && (
              <div className="animate-scale-in mb-6 rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-8">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 sm:h-11 sm:w-11">
                      <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-extrabold text-[#18181b] sm:text-xl">
                        Order Placed — {confirmedOrder.orderNumber}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569] sm:text-sm">
                        Your order is saved with status <strong>Pending</strong>. KenoStores
                        will confirm your delivery fee based on your location during the
                        verification call or message.
                      </p>
                      <div className="mt-3 inline-flex items-start gap-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-3 py-2 text-xs font-medium text-[#334155]">
                        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563eb]" />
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
                      className="glass-btn glass-btn-blue-liquid-active h-10 w-full rounded-xl px-4 text-xs font-bold uppercase tracking-[0.12em] sm:w-auto"
                    >
                      View Orders
                    </button>
                  </div>
                </div>
              </div>
            )}

            {resolvedItems.length === 0 ? (
              <div className="rounded-3xl border border-white/90 bg-white/80 px-5 py-14 text-center shadow-sm backdrop-blur-xl sm:px-6 sm:py-16">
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
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
                {/* Left: Cart Items with Inline Variation Switcher */}
                <div className="space-y-3 lg:col-span-7">
                  {resolvedItems.map((item) => {
                    const product = productMap.get(item.productId);
                    const colorVariants =
                      product && Array.isArray(product.colorVariants)
                        ? product.colorVariants
                        : [];
                    const sizeOptions =
                      product && Array.isArray(product.sizes) && product.sizes.length > 0
                        ? product.sizes
                        : DEFAULT_SIZES;
                    const canChangeVariation =
                      colorVariants.length > 0 || sizeOptions.length > 1;
                    const isEditorOpen = expandedEditorKey === item.key;

                    return (
                      <div
                        key={item.key}
                        className="rounded-2xl border border-[#e2e8f0] bg-white/95 p-3 shadow-sm transition-colors sm:p-4"
                      >
                        <div className="flex items-start gap-3 sm:items-center sm:gap-4">
                          {/* Cover Image (live admin variation image for selected colour) */}
                          <div className="h-24 w-[76px] shrink-0 overflow-hidden rounded-xl border border-slate-100 bg-[#f1f5f9] sm:h-24 sm:w-20">
                            <img
                              src={item.image}
                              alt={
                                item.colorName && item.colorName !== 'Standard'
                                  ? `${item.name} - ${item.colorName}`
                                  : item.name
                              }
                              className="h-full w-full object-cover transition-opacity duration-200"
                            />
                          </div>

                          {/* Product Info */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="line-clamp-2 break-words font-display text-sm font-bold leading-snug text-[#18181b] sm:text-base">
                                {item.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(item.key)}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-rose-50 hover:text-rose-600 sm:h-8 sm:w-8"
                                aria-label={`Remove ${item.name}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748b]">
                              {item.colorName && item.colorName !== 'Standard' && (
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className="inline-block h-3 w-3 rounded-full border border-slate-300 shadow-inner"
                                    style={{ backgroundColor: item.colorHex || '#2563eb' }}
                                  />
                                  <span className="font-semibold text-[#334155]">
                                    {item.colorName}
                                  </span>
                                </span>
                              )}
                              <span>
                                Size:{' '}
                                <span className="font-semibold text-[#334155]">
                                  {item.size}
                                </span>
                              </span>
                            </div>

                            {/* Price + Qty row */}
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <p className="font-display text-sm font-extrabold text-[#1d4ed8] tabular-nums sm:text-base">
                                {formatTaka(item.price * item.quantity)}
                              </p>

                              <div className="flex items-center gap-2">
                                {canChangeVariation && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedEditorKey((prev) =>
                                        prev === item.key ? null : item.key
                                      )
                                    }
                                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                                      isEditorOpen
                                        ? 'border-[#2563eb] bg-[#eff6ff] text-[#1d4ed8]'
                                        : 'border-slate-200 bg-slate-50 text-[#334155] hover:border-[#93c5fd] hover:text-[#1d4ed8]'
                                    }`}
                                    aria-expanded={isEditorOpen}
                                  >
                                    <SlidersHorizontal className="h-3 w-3" />
                                    <span>{isEditorOpen ? 'Done' : 'Change'}</span>
                                  </button>
                                )}

                                <div className="flex items-center gap-0.5 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] p-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateQty(item.key, -1)}
                                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#1e3a8a] hover:bg-[#dbeafe]"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="min-w-[22px] text-center text-xs font-bold tabular-nums text-[#18181b]">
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
                          </div>
                        </div>

                        {/* Inline Variation Picker (Colour + Admin Variant Photo + Size) */}
                        {isEditorOpen && canChangeVariation && (
                          <div className="animate-scale-in mt-3 space-y-3 border-t border-slate-100 pt-3">
                            {colorVariants.length > 0 && product && (
                              <div>
                                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#475569]">
                                  Colour ·{' '}
                                  <span className="text-[#1d4ed8]">
                                    {item.colorName}
                                  </span>
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {colorVariants.map((variant) => {
                                    const active =
                                      variant.name.toLowerCase() ===
                                      (item.colorName || '').toLowerCase();
                                    return (
                                      <button
                                        key={variant.id}
                                        type="button"
                                        onClick={() =>
                                          handleSelectVariantColor(item, product, variant)
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 text-xs font-semibold transition-all ${
                                          active
                                            ? 'border-[#2563eb] bg-[#eff6ff] text-[#1e3a8a] ring-1 ring-[#2563eb]/30'
                                            : 'border-slate-200 bg-white text-[#334155] hover:border-[#93c5fd]'
                                        }`}
                                      >
                                        {variant.imageUrl ? (
                                          <img
                                            src={variant.imageUrl}
                                            alt={variant.name}
                                            className="h-5 w-5 rounded-md object-cover border border-black/10"
                                          />
                                        ) : (
                                          <span
                                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                                            style={{
                                              backgroundColor: variant.hex || '#2563eb',
                                            }}
                                          />
                                        )}
                                        <span>{variant.name}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            <div>
                              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#475569]">
                                Size ·{' '}
                                <span className="text-[#1d4ed8]">{item.size}</span>
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {sizeOptions.map((sz) => {
                                  const active = sz === item.size;
                                  return (
                                    <button
                                      key={sz}
                                      type="button"
                                      onClick={() => handleSelectVariantSize(item, sz)}
                                      className={`h-8 min-w-[40px] rounded-lg border px-2.5 text-xs font-bold transition-all ${
                                        active
                                          ? 'border-[#2563eb] bg-[#2563eb] text-white shadow-sm'
                                          : 'border-slate-200 bg-white text-[#334155] hover:border-[#93c5fd]'
                                      }`}
                                    >
                                      {sz}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Right: Delivery & Place Order Form */}
                <form
                  onSubmit={handleSubmitOrder}
                  noValidate
                  className="rounded-3xl border border-white/90 bg-white/90 p-4 shadow-[0_20px_50px_-24px_rgba(37,99,235,0.2)] backdrop-blur-xl sm:p-6 lg:col-span-5"
                >
                  <h2 className="font-display text-xl font-extrabold text-[#18181b]">
                    Delivery Details
                  </h2>
                  <p className="mt-1 text-xs text-[#64748b]">
                    Fill in your delivery information. A verification email will be sent once
                    you place the order.
                  </p>

                  {/* Compact Selected Variations Preview inside Checkout */}
                  <div className="mt-4 space-y-2 rounded-2xl border border-slate-100 bg-slate-50/80 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#475569]">
                      Selected Items ({resolvedItems.reduce((s, i) => s + i.quantity, 0)})
                    </p>
                    <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                      {resolvedItems.map((item) => (
                        <div
                          key={`summary-${item.key}`}
                          className="flex items-center justify-between gap-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <img
                              src={item.image}
                              alt={item.name}
                              className="h-10 w-9 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#18181b]">
                                {item.name}
                              </p>
                              <p className="flex flex-wrap items-center gap-1 text-[11px] text-[#64748b]">
                                {item.colorName && item.colorName !== 'Standard' && (
                                  <span className="inline-flex items-center gap-1">
                                    <span
                                      className="inline-block h-2 w-2 rounded-full border border-slate-300"
                                      style={{ backgroundColor: item.colorHex || '#2563eb' }}
                                    />
                                    <span>{item.colorName}</span>
                                    <span>·</span>
                                  </span>
                                )}
                                <span>{item.size}</span>
                                <span>× {item.quantity}</span>
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-[#1d4ed8] tabular-nums">
                            {formatTaka(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 space-y-3.5">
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
                        placeholder="Enter your full name"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ord-phone"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Mobile Number *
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

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="ord-division"
                          className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                        >
                          Division *
                        </label>
                        <select
                          id="ord-division"
                          value={division}
                          onChange={(e) => handleDivisionChange(e.target.value)}
                          className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        >
                          {BD_DIVISIONS.map((div) => (
                            <option key={div} value={div}>
                              {div}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="ord-district"
                          className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                        >
                          District *
                        </label>
                        {districtOptions.length > 0 ? (
                          <select
                            id="ord-district"
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                            className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                          >
                            {districtOptions.map((dist) => (
                              <option key={dist} value={dist}>
                                {dist}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id="ord-district"
                            type="text"
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                            className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                            placeholder="District name"
                          />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="ord-upazila"
                          className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                        >
                          Upazila / Thana *
                        </label>
                        <input
                          id="ord-upazila"
                          type="text"
                          value={upazila}
                          onChange={(e) => setUpazila(e.target.value)}
                          className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                          placeholder="e.g., Mirpur, Dhanmondi, Savar"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ord-postcode"
                          className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                        >
                          Postcode
                        </label>
                        <input
                          id="ord-postcode"
                          type="text"
                          value={postcode}
                          onChange={(e) => setPostcode(e.target.value)}
                          className="h-11 w-full rounded-xl border border-[#e2e8f0] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                          placeholder="Optional"
                          maxLength={12}
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="ord-address"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Full Delivery Address *
                      </label>
                      <textarea
                        id="ord-address"
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        className="w-full rounded-xl border border-[#bfdbfe] bg-white px-3.5 py-2.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="House no., road, sector / village, landmark"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ord-notes"
                        className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#334155]"
                      >
                        Order Notes (optional)
                      </label>
                      <input
                        id="ord-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#e2e8f0] bg-white px-3.5 text-sm focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                        placeholder="Any delivery or fitting instructions"
                      />
                    </div>
                  </div>

                  {/* Summary — no delivery fee added */}
                  <div className="mt-5 space-y-3 border-t border-[#e2e8f0] pt-4">
                    <div className="flex items-baseline justify-between text-base font-extrabold text-[#18181b]">
                      <span>Total</span>
                      <span className="font-display text-xl text-[#1d4ed8] tabular-nums">
                        {formatTaka(total)}
                      </span>
                    </div>

                    <div className="flex items-start gap-2 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] px-3 py-2.5 text-xs leading-relaxed text-[#1e3a8a]">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563eb]" />
                      <span>
                        Delivery fee is not included here because it depends on where you
                        live. <strong>KenoStores will confirm the delivery fee</strong>{' '}
                        during the call or verification step.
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
                    {placingOrder ? 'Placing Order...' : `Place Order · ${formatTaka(total)}`}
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
                <h2 className="font-display text-xl font-extrabold text-[#18181b] sm:text-2xl">
                  Your Orders
                </h2>
                <p className="text-xs text-[#64748b] sm:text-sm">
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
                  const locationParts = [
                    order.upazila,
                    order.district,
                    order.division,
                  ].filter(Boolean);
                  return (
                    <article
                      key={order.id}
                      className="rounded-3xl border border-[#e2e8f0] bg-white/95 p-4 shadow-sm sm:p-6"
                    >
                      <div className="flex flex-col gap-3 border-b border-[#e2e8f0] pb-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-extrabold text-[#18181b] sm:text-lg">
                              {order.orderNumber}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] ${badge.className}`}
                            >
                              <StatusIcon className="h-3.5 w-3.5" />
                              {badge.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#64748b]">
                            Placed {new Date(order.createdAt).toLocaleString()} · Delivery fee
                            confirmed during call/verification
                          </p>
                        </div>

                        <div className="flex items-baseline justify-between gap-2 sm:block sm:text-right">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#64748b]">
                            Total
                          </p>
                          <p className="font-display text-lg font-extrabold text-[#1d4ed8] tabular-nums sm:text-xl">
                            {formatTaka(order.total)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        {order.items.map((item) => {
                          const cover = resolveItemCoverImage(
                            item,
                            productMap.get(item.productId)
                          );
                          return (
                            <div
                              key={`${order.id}-${item.key}`}
                              className="flex items-center justify-between gap-3"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <img
                                  src={cover}
                                  alt={item.name}
                                  className="h-12 w-10 shrink-0 rounded-lg bg-[#f1f5f9] object-cover"
                                />
                                <div className="min-w-0">
                                  <p className="line-clamp-2 break-words text-sm font-semibold leading-snug text-[#18181b]">
                                    {item.name}
                                  </p>
                                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748b]">
                                    {item.colorName && item.colorName !== 'Standard' && (
                                      <span className="inline-flex items-center gap-1">
                                        <span
                                          className="inline-block h-2.5 w-2.5 rounded-full border border-slate-300"
                                          style={{
                                            backgroundColor: item.colorHex || '#2563eb',
                                          }}
                                        />
                                        {item.colorName} ·
                                      </span>
                                    )}
                                    <span>
                                      Size {item.size} · Qty {item.quantity}
                                    </span>
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 text-sm font-bold text-[#334155] tabular-nums">
                                {formatTaka(item.price * item.quantity)}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 space-y-1 rounded-xl bg-[#f8fafc] px-3.5 py-2.5 text-xs text-[#475569]">
                        <p>
                          <span className="font-semibold text-[#18181b]">Deliver to:</span>{' '}
                          {order.customerName} ({order.phone})
                        </p>
                        <p>
                          {locationParts.length > 0 && (
                            <>
                              {locationParts.join(', ')}
                              {order.postcode ? ` - ${order.postcode}` : ''} —{' '}
                            </>
                          )}
                          {order.deliveryAddress}
                        </p>
                        {order.notes && (
                          <p>
                            <span className="font-semibold text-[#18181b]">Notes:</span>{' '}
                            {order.notes}
                          </p>
                        )}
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
