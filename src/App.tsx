import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  CLOTH_3D_MODELS,
  COLLECTION_PRODUCTS,
  HERO_FEATURED_SHIRT,
  type ProductItem,
  type SizeOption,
} from './data/catalog';
import type { HeaderNavKey } from './data/terms';
import { Header, type HeroThemeMode } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ModelShowcaseSection } from './components/ModelShowcaseSection';
import { StoreProductsSection } from './components/StoreProductsSection';
import { FooterSection } from './components/FooterSection';
import { TermsPage } from './components/TermsPage';
import { ProductCatalogPage } from './components/ProductCatalogPage';
import { AdminPanel } from './components/AdminPanel';
import { LoginPage } from './components/LoginPage';
import { CartOrdersPage } from './components/CartOrdersPage';
import { QuickViewModal } from './components/QuickViewModal';
import { SavedDrawer } from './components/SavedDrawer';
import { GlobalFluidOverlay } from './components/GlobalFluidOverlay';
import { useLiquidButtonFX } from './hooks/useLiquidButtonFX';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { animateFlyToCart } from './utils/flyToCart';
import {
  fetchCustomerAuthStatus,
  fetchStorefront,
  fetchUserCart,
  logoutCustomer,
  saveUserCart,
} from './services/storeApi';
import type {
  CustomerUser,
  OrderItem,
  ProductColorVariant,
  StoreCategory,
  StoreProduct,
} from './types/store';

const SAVED_STORAGE_KEY = 'keno_store_saved_v1';

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

type AppRoute = 'home' | 'admin' | 'terms' | 'login' | 'cart' | 'product';

function resolveRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '');
  if (normalized === '/admin') return 'admin';
  if (normalized === '/terms' || normalized === '/terms-and-conditions') return 'terms';
  if (normalized === '/login') return 'login';
  if (normalized === '/cart' || normalized === '/orders') return 'cart';
  if (normalized.startsWith('/product/') && normalized.length > '/product/'.length) {
    return 'product';
  }
  return 'home';
}

function extractProductId(pathname: string): string | null {
  const normalized = pathname.replace(/\/+$/, '');
  if (!normalized.startsWith('/product/')) return null;
  const raw = normalized.slice('/product/'.length);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function extractVariantId(search: string): string | null {
  if (!search) return null;
  try {
    return new URLSearchParams(search).get('variant');
  } catch {
    return null;
  }
}

type PendingAction =
  | {
      kind: 'add';
      item: Omit<OrderItem, 'quantity'>;
      quantity?: number;
      goToCart?: boolean;
      returnPath?: string;
    }
  | { kind: 'openCart'; tab: 'cart' | 'orders' }
  | null;

export default function App() {
  useLiquidButtonFX();

  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? resolveRoute(window.location.pathname) : 'home'
  );
  const [activeProductId, setActiveProductId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractProductId(window.location.pathname) : null
  );
  const [activeProductVariantId, setActiveProductVariantId] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractVariantId(window.location.search) : null
  );
  const [cartInitialTab, setCartInitialTab] = useState<'cart' | 'orders'>(() =>
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '') === '/orders'
      ? 'orders'
      : 'cart'
  );

  const [themeMode, setThemeMode] = useState<HeroThemeMode>('night');
  const [activeNav, setActiveNav] = useState<HeaderNavKey>('hero');
  const [searchQuery, setSearchQuery] = useState('');

  // Storefront database state (categories in exact admin drag order + public products)
  const [storeCategories, setStoreCategories] = useState<StoreCategory[]>([]);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [storeLoading, setStoreLoading] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);

  // Customer auth state
  const [currentUser, setCurrentUser] = useState<CustomerUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [oauthProviders, setOauthProviders] = useState<{
    google: boolean;
    facebook: boolean;
  }>({ google: false, facebook: false });
  const [loginReason, setLoginReason] = useState<string | null>(null);
  const pendingActionRef = useRef<PendingAction>(null);

  // Server-synced cart (only populated when customer is signed in)
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [cartBump, setCartBump] = useState(false);

  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readStored(SAVED_STORAGE_KEY, [])
  );
  const [savedOpen, setSavedOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<ProductItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const anyOverlayOpen = Boolean(quickViewProduct || savedOpen);
  const { scrollTo: smoothScrollTo } = useSmoothScroll({
    enabled:
      route === 'home' || route === 'terms' || route === 'cart' || route === 'product',
    paused: anyOverlayOpen,
    routeKey: `${route}:${activeProductId ?? ''}`,
  });
  const smoothScrollToRef = useRef(smoothScrollTo);
  smoothScrollToRef.current = smoothScrollTo;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2600);
  }, []);

  const triggerCartBump = useCallback(() => {
    setCartBump(false);
    window.requestAnimationFrame(() => {
      setCartBump(true);
      window.setTimeout(() => setCartBump(false), 500);
    });
  }, []);

  const storefrontLoadedRef = useRef(false);
  const visitedAdminRef = useRef(false);

  const loadStorefront = useCallback(async () => {
    setStoreLoading(true);
    setStoreError(null);
    try {
      const data = await fetchStorefront();
      setStoreCategories(data.categories);
      setStoreProducts(data.products);
      storefrontLoadedRef.current = true;
    } catch (err) {
      setStoreError(
        err instanceof Error ? err.message : 'Could not load store products.'
      );
    } finally {
      setStoreLoading(false);
    }
  }, []);

  useEffect(() => {
    if (route === 'admin') {
      visitedAdminRef.current = true;
      return;
    }
    if (route === 'home' || route === 'cart' || route === 'product') {
      if (!storefrontLoadedRef.current || visitedAdminRef.current) {
        visitedAdminRef.current = false;
        void loadStorefront();
      }
    }
  }, [route, loadStorefront]);

  // Initial customer session check
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await fetchCustomerAuthStatus();
        if (!active) return;
        setOauthProviders(status.providers);
        if (status.authenticated && status.user) {
          setCurrentUser(status.user);
          try {
            const serverCart = await fetchUserCart();
            if (active) setCart(serverCart);
          } catch {
            // ignore transient cart load failure
          }
        }
      } catch {
        // leave signed out
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const next = resolveRoute(window.location.pathname);
      setRoute(next);
      setActiveProductId(extractProductId(window.location.pathname));
      setActiveProductVariantId(extractVariantId(window.location.search));
      if (window.location.pathname.replace(/\/+$/, '') === '/orders') {
        setCartInitialTab('orders');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((path: string) => {
    const [pathnamePart, searchPart = ''] = path.split('?');
    const fullCurrent = `${window.location.pathname}${window.location.search}`;
    if (fullCurrent !== path) {
      window.history.pushState({}, '', path);
    }
    if (pathnamePart === '/orders') setCartInitialTab('orders');
    if (pathnamePart === '/cart') setCartInitialTab('cart');
    const nextRoute = resolveRoute(pathnamePart);
    setRoute(nextRoute);
    setActiveProductId(extractProductId(pathnamePart));
    setActiveProductVariantId(extractVariantId(searchPart ? `?${searchPart}` : ''));
    if (nextRoute === 'terms') setActiveNav('terms');
    if (nextRoute === 'home') setActiveNav('hero');
    smoothScrollToRef.current(0, true);
  }, []);

  const openProductPage = useCallback(
    (product: StoreProduct, variant: ProductColorVariant | null = null) => {
      const base = `/product/${encodeURIComponent(product.id)}`;
      const fullPath = variant?.id
        ? `${base}?variant=${encodeURIComponent(variant.id)}`
        : base;
      navigateTo(fullPath);
    },
    [navigateTo]
  );

  // Redirect logged-out users away from /cart straight to /login
  useEffect(() => {
    if (authChecked && route === 'cart' && !currentUser) {
      pendingActionRef.current = { kind: 'openCart', tab: cartInitialTab };
      setLoginReason('Sign in to view your cart and track your orders.');
      navigateTo('/login');
    }
  }, [authChecked, route, currentUser, cartInitialTab, navigateTo]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // ignore storage quota errors
    }
  }, [savedIds]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickViewProduct(null);
        setSavedOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const syncCartToServer = useCallback(async (nextCart: OrderItem[]) => {
    try {
      await saveUserCart(nextCart);
    } catch {
      // non-fatal background sync error
    }
  }, []);

  const mergeCartItem = useCallback(
    (
      current: OrderItem[],
      item: Omit<OrderItem, 'quantity'>,
      quantity = 1
    ): OrderItem[] => {
      const addQty = Math.min(Math.max(quantity, 1), 50);
      const existing = current.find((i) => i.key === item.key);
      if (existing) {
        return current.map((i) =>
          i.key === item.key
            ? { ...i, quantity: Math.min(i.quantity + addQty, 50) }
            : i
        );
      }
      return [...current, { ...item, quantity: addQty }];
    },
    []
  );

  const addItemWithAuthGate = useCallback(
    (
      item: Omit<OrderItem, 'quantity'>,
      sourceEl: HTMLElement | null,
      options?: { goToCart?: boolean; quantity?: number }
    ) => {
      const qty = options?.quantity ?? 1;
      if (!currentUser) {
        const currentReturnPath =
          typeof window !== 'undefined' && route === 'product'
            ? `${window.location.pathname}${window.location.search}`
            : '/';
        pendingActionRef.current = {
          kind: 'add',
          item,
          quantity: qty,
          goToCart: options?.goToCart,
          returnPath: currentReturnPath,
        };
        setQuickViewProduct(null);
        setLoginReason(`Sign in to add "${item.name}" to your cart and place orders.`);
        navigateTo('/login');
        return;
      }

      const nextCart = mergeCartItem(cart, item, qty);
      setCart(nextCart);
      void syncCartToServer(nextCart);

      if (options?.goToCart) {
        setQuickViewProduct(null);
        navigateTo('/cart');
      } else {
        animateFlyToCart(sourceEl, item.image, triggerCartBump);
        showToast(
          qty > 1
            ? `Added ${qty} × ${item.name} (${item.size}) to cart`
            : `Added ${item.name} (${item.size}) to cart`
        );
      }
    },
    [currentUser, cart, route, mergeCartItem, syncCartToServer, navigateTo, triggerCartBump, showToast]
  );

  const handleAuthenticated = useCallback(
    async (user: CustomerUser) => {
      setCurrentUser(user);
      setLoginReason(null);

      let serverCart: OrderItem[] = [];
      try {
        serverCart = await fetchUserCart();
      } catch {
        serverCart = [];
      }

      const pending = pendingActionRef.current;
      pendingActionRef.current = null;

      if (pending?.kind === 'add') {
        const merged = mergeCartItem(serverCart, pending.item, pending.quantity ?? 1);
        setCart(merged);
        void syncCartToServer(merged);
        showToast(`Welcome, ${user.name}! Added ${pending.item.name} to cart.`);
        navigateTo(pending.goToCart ? '/cart' : pending.returnPath || '/');
        if (!pending.goToCart) {
          window.setTimeout(triggerCartBump, 250);
        }
        return;
      }

      setCart(serverCart);
      showToast(`Signed in as ${user.name}`);
      if (pending?.kind === 'openCart') {
        navigateTo(pending.tab === 'orders' ? '/orders' : '/cart');
      } else {
        navigateTo('/cart');
      }
    },
    [mergeCartItem, syncCartToServer, showToast, navigateTo, triggerCartBump]
  );

  const handleSignOut = useCallback(async () => {
    await logoutCustomer();
    setCurrentUser(null);
    setCart([]);
    showToast('Signed out');
    navigateTo('/');
  }, [navigateTo, showToast]);

  const handleOpenCart = useCallback(() => {
    if (!currentUser) {
      pendingActionRef.current = { kind: 'openCart', tab: 'cart' };
      setLoginReason('Sign in to open your cart and view your orders.');
      navigateTo('/login');
      return;
    }
    navigateTo('/cart');
  }, [currentUser, navigateTo]);

  const handleOpenAccount = useCallback(() => {
    if (!currentUser) {
      pendingActionRef.current = { kind: 'openCart', tab: 'orders' };
      setLoginReason('Sign in to manage your cart and check order status.');
      navigateTo('/login');
      return;
    }
    navigateTo('/orders');
  }, [currentUser, navigateTo]);

  const handleAddStoreProductToCart = (
    product: StoreProduct,
    size: string,
    sourceEl: HTMLElement | null,
    variant: ProductColorVariant | null = null,
    quantity = 1
  ) => {
    const resolvedVariant =
      variant ??
      (Array.isArray(product.colorVariants) && product.colorVariants.length > 0
        ? product.colorVariants[0]
        : null);
    const colorName = resolvedVariant?.name || 'Standard';
    const colorHex = resolvedVariant?.hex || '#2563eb';
    const image = resolvedVariant?.imageUrl || product.coverImage;
    const resolvedSize =
      size ||
      (Array.isArray(product.sizes) && product.sizes.length > 0
        ? product.sizes.includes('M')
          ? 'M'
          : product.sizes[0]
        : 'M');

    addItemWithAuthGate(
      {
        key: `${product.id}__${colorName}__${resolvedSize}`,
        productId: product.id,
        name: product.name,
        colorName,
        colorHex,
        size: resolvedSize,
        price: product.price,
        image,
      },
      sourceEl,
      { quantity }
    );
  };

  const handleBuyStoreProductNow = (
    product: StoreProduct,
    size: string,
    variant: ProductColorVariant | null = null,
    quantity = 1
  ) => {
    const resolvedVariant =
      variant ??
      (Array.isArray(product.colorVariants) && product.colorVariants.length > 0
        ? product.colorVariants[0]
        : null);
    const colorName = resolvedVariant?.name || 'Standard';
    const colorHex = resolvedVariant?.hex || '#2563eb';
    const image = resolvedVariant?.imageUrl || product.coverImage;
    const resolvedSize =
      size ||
      (Array.isArray(product.sizes) && product.sizes.length > 0
        ? product.sizes.includes('M')
          ? 'M'
          : product.sizes[0]
        : 'M');

    addItemWithAuthGate(
      {
        key: `${product.id}__${colorName}__${resolvedSize}`,
        productId: product.id,
        name: product.name,
        colorName,
        colorHex,
        size: resolvedSize,
        price: product.price,
        image,
      },
      null,
      { goToCart: true, quantity }
    );
  };

  const handleAddProductToCart = (
    product: ProductItem,
    colorIndex: number,
    size: SizeOption
  ) => {
    const color = product.colors[colorIndex] ?? product.colors[0];
    addItemWithAuthGate(
      {
        key: `${product.id}__${color.name}__${size}`,
        productId: product.id,
        name: product.name,
        colorName: color.name,
        colorHex: color.hex,
        size,
        price: product.price,
        image: product.image,
      },
      null
    );
  };

  const handleBuyProductNow = (
    product: ProductItem,
    colorIndex: number,
    size: SizeOption
  ) => {
    const color = product.colors[colorIndex] ?? product.colors[0];
    addItemWithAuthGate(
      {
        key: `${product.id}__${color.name}__${size}`,
        productId: product.id,
        name: product.name,
        colorName: color.name,
        colorHex: color.hex,
        size,
        price: product.price,
        image: product.image,
      },
      null,
      { goToCart: true }
    );
  };

  const handleUpdateQty = (key: string, delta: number) => {
    const next = cart
      .map((item) =>
        item.key === key
          ? { ...item, quantity: Math.min(Math.max(item.quantity + delta, 0), 50) }
          : item
      )
      .filter((item) => item.quantity > 0);
    setCart(next);
    void syncCartToServer(next);
  };

  const handleRemoveItem = (key: string) => {
    const next = cart.filter((item) => item.key !== key);
    setCart(next);
    void syncCartToServer(next);
  };

  const handleUpdateItemVariation = (
    oldKey: string,
    patch: {
      size?: string;
      colorName?: string;
      colorHex?: string;
      image?: string;
    }
  ) => {
    const target = cart.find((item) => item.key === oldKey);
    if (!target) return;

    const nextSize = patch.size ?? target.size;
    const nextColorName = patch.colorName ?? target.colorName;
    const nextColorHex = patch.colorHex ?? target.colorHex;
    const nextImage = patch.image ?? target.image;
    const nextKey = `${target.productId}__${nextColorName}__${nextSize}`;

    if (nextKey === oldKey) {
      // Only image/hex may have refreshed
      const refreshed = cart.map((item) =>
        item.key === oldKey
          ? {
              ...item,
              colorHex: nextColorHex,
              image: nextImage,
            }
          : item
      );
      setCart(refreshed);
      void syncCartToServer(refreshed);
      return;
    }

    const existingDuplicate = cart.find((item) => item.key === nextKey);
    const next = existingDuplicate
      ? cart
          .filter((item) => item.key !== oldKey)
          .map((item) =>
            item.key === nextKey
              ? {
                  ...item,
                  quantity: Math.min(item.quantity + target.quantity, 50),
                  colorHex: nextColorHex,
                  image: nextImage,
                }
              : item
          )
      : cart.map((item) =>
          item.key === oldKey
            ? {
                ...item,
                key: nextKey,
                size: nextSize,
                colorName: nextColorName,
                colorHex: nextColorHex,
                image: nextImage,
              }
            : item
        );

    setCart(next);
    void syncCartToServer(next);
  };

  const handleClearCart = () => {
    setCart([]);
    void syncCartToServer([]);
  };

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const scrollToSection = (id: string) => {
    smoothScrollTo(`#${id}`);
  };

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const savedProducts = useMemo(() => {
    const allProducts = [HERO_FEATURED_SHIRT, ...COLLECTION_PRODUCTS];
    return allProducts.filter((p) => savedIds.includes(p.id));
  }, [savedIds]);

  const activeStoreProduct = useMemo(() => {
    if (!activeProductId) return null;
    return storeProducts.find((p) => p.id === activeProductId) ?? null;
  }, [activeProductId, storeProducts]);

  const handleSelectNav = (nav: HeaderNavKey) => {
    setActiveNav(nav);
    if (nav === 'hero') {
      smoothScrollTo(0);
    } else if (nav === 'preview') {
      scrollToSection('models-3d');
    } else if (nav === 'products') {
      scrollToSection('products');
    } else if (nav === 'terms') {
      navigateTo('/terms');
    } else if (nav === 'contact') {
      scrollToSection('contact');
    }
  };

  const renderRouteContent = () => {
    if (route === 'admin') {
      return <AdminPanel onBackToStore={() => navigateTo('/')} />;
    }

    if (route === 'terms') {
      return (
        <TermsPage
          onBackToStore={() => navigateTo('/')}
          onScrollTop={() => smoothScrollTo(0)}
        />
      );
    }

    if (route === 'login') {
      return (
        <LoginPage
          reasonMessage={loginReason}
          providers={oauthProviders}
          onBackToStore={() => {
            pendingActionRef.current = null;
            setLoginReason(null);
            navigateTo('/');
          }}
          onAuthenticated={handleAuthenticated}
        />
      );
    }

    if (route === 'product') {
      return (
        <>
          <ProductCatalogPage
            product={activeStoreProduct}
            categories={storeCategories}
            allProducts={storeProducts}
            loading={storeLoading}
            initialVariantId={activeProductVariantId}
            cartCount={cartCount}
            cartBump={cartBump}
            onBackToStore={() => {
              navigateTo('/');
              window.setTimeout(() => {
                smoothScrollToRef.current('#products');
              }, 80);
            }}
            onOpenHome={() => navigateTo('/')}
            onOpenCart={handleOpenCart}
            onSelectProduct={openProductPage}
            onAddToBag={handleAddStoreProductToCart}
            onBuyNow={handleBuyStoreProductNow}
          />
          {toast && (
            <div
              className="animate-scale-in fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-[#18181b]/90 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md"
              role="status"
              aria-live="polite"
            >
              <Check className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span className="whitespace-nowrap">{toast}</span>
            </div>
          )}
        </>
      );
    }

    if (route === 'cart') {
      if (!currentUser) {
        return (
          <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fff5fa] via-[#fdfdff] to-[#e9f2ff]">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
          </div>
        );
      }
      return (
        <CartOrdersPage
          user={currentUser}
          items={cart}
          products={storeProducts}
          initialTab={cartInitialTab}
          onUpdateQty={handleUpdateQty}
          onUpdateVariation={handleUpdateItemVariation}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onBackToStore={() => navigateTo('/')}
          onSignOut={handleSignOut}
        />
      );
    }

    return null;
  };

  const alternateRoute = renderRouteContent();

  return (
    <>
      <GlobalFluidOverlay />
      {alternateRoute ?? (
        <div
          className={`min-h-screen transition-colors duration-500 ${
            themeMode === 'night' ? 'bg-[#06070c] text-white' : 'bg-[#f4f8ff] text-[#18181b]'
          }`}
        >
          <Header
        themeMode={themeMode}
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        cartCount={cartCount}
        cartBump={cartBump}
        savedCount={savedIds.length}
        currentUser={currentUser}
        onOpenAccount={handleOpenAccount}
        onOpenCart={handleOpenCart}
        onOpenSaved={() => setSavedOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim().length === 1) {
            setActiveNav('products');
            scrollToSection('products');
          }
        }}
      />

      <main>
        <HeroSection
          themeMode={themeMode}
          onToggleThemeMode={setThemeMode}
        />

        <ModelShowcaseSection models={CLOTH_3D_MODELS} />

        <StoreProductsSection
          categories={storeCategories}
          products={storeProducts}
          loading={storeLoading}
          error={storeError}
          searchQuery={searchQuery}
          onSelectProduct={(prod, variant) => {
            openProductPage(prod, variant);
          }}
          onQuickAdd={(prod, sourceEl, variant) => {
            const defaultSize =
              Array.isArray(prod.sizes) && prod.sizes.length > 0
                ? prod.sizes.includes('M')
                  ? 'M'
                  : prod.sizes[0]
                : 'M';
            handleAddStoreProductToCart(prod, defaultSize, sourceEl, variant);
          }}
          onOpenAdmin={() => navigateTo('/admin')}
        />
      </main>

      <FooterSection
        onOpenTerms={() => navigateTo('/terms')}
      />

      <SavedDrawer
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        products={savedProducts}
        onToggleSave={handleToggleSave}
        onMoveToCart={(product, colorIdx, sz) => {
          setSavedOpen(false);
          const color = product.colors[colorIdx] ?? product.colors[0];
          addItemWithAuthGate(
            {
              key: `${product.id}__${color.name}__${sz}`,
              productId: product.id,
              name: product.name,
              colorName: color.name,
              colorHex: color.hex,
              size: sz,
              price: product.price,
              image: product.image,
            },
            null,
            { goToCart: true }
          );
        }}
      />

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        isSaved={quickViewProduct ? savedIds.includes(quickViewProduct.id) : false}
        onToggleSave={handleToggleSave}
        onAddToCart={handleAddProductToCart}
        onBuyNow={handleBuyProductNow}
      />

      {toast && (
        <div
          className="animate-scale-in fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-[#18181b]/90 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <Check className="h-3.5 w-3.5 text-[#38bdf8]" />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}
        </div>
      )}
    </>
  );
}
