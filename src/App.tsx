import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import {
  CLOTH_3D_MODELS,
  COLLECTION_PRODUCTS,
  HERO_FEATURED_SHIRT,
  KENO_LOGO_URL,
  type CartItem,
  type NavCategory,
  type ProductItem,
  type SizeOption,
} from './data/catalog';
import { Header, type HeroThemeMode } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ModelShowcaseSection } from './components/ModelShowcaseSection';
import { StoreProductsSection } from './components/StoreProductsSection';
import { ProductDetailModal } from './components/ProductDetailModal';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { QuickViewModal } from './components/QuickViewModal';
import { SavedDrawer } from './components/SavedDrawer';
import { useLiquidButtonFX } from './hooks/useLiquidButtonFX';
import { fetchStorefront } from './services/storeApi';
import type { StoreCategory, StoreProduct } from './types/store';

const CART_STORAGE_KEY = 'keno_store_cart_v1';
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

function isAdminPath(pathname: string): boolean {
  const normalized = pathname.replace(/\/+$/, '');
  return normalized === '/admin';
}

export default function App() {
  useLiquidButtonFX();

  const [routeIsAdmin, setRouteIsAdmin] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isAdminPath(window.location.pathname) : false
  );

  const [themeMode, setThemeMode] = useState<HeroThemeMode>('night');
  const [activeCategory, setActiveCategory] = useState<NavCategory>('Home');
  const [searchQuery, setSearchQuery] = useState('');

  // Storefront database state (categories in exact admin drag order + public products)
  const [storeCategories, setStoreCategories] = useState<StoreCategory[]>([]);
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [storeLoading, setStoreLoading] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [selectedStoreProduct, setSelectedStoreProduct] = useState<StoreProduct | null>(
    null
  );

  const [cart, setCart] = useState<CartItem[]>(() => readStored(CART_STORAGE_KEY, []));
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    readStored(SAVED_STORAGE_KEY, [])
  );

  const [cartOpen, setCartOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<ProductItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadStorefront = useCallback(async () => {
    setStoreLoading(true);
    setStoreError(null);
    try {
      const data = await fetchStorefront();
      setStoreCategories(data.categories);
      setStoreProducts(data.products);
    } catch (err) {
      setStoreError(
        err instanceof Error ? err.message : 'Could not load store products.'
      );
    } finally {
      setStoreLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!routeIsAdmin) {
      void loadStorefront();
    }
  }, [routeIsAdmin, loadStorefront]);

  useEffect(() => {
    const handlePopState = () => {
      setRouteIsAdmin(isAdminPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((path: '/' | '/admin') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRouteIsAdmin(path === '/admin');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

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
        setSelectedStoreProduct(null);
        setCartOpen(false);
        setSavedOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2400);
  };

  const upsertCartItem = (item: Omit<CartItem, 'quantity'>) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.key === item.key);
      if (existing) {
        return prev.map((i) =>
          i.key === item.key ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const handleAddStoreProductToCart = (product: StoreProduct, size: SizeOption) => {
    upsertCartItem({
      key: `${product.id}__${size}`,
      productId: product.id,
      name: product.name,
      colorName: 'Standard',
      colorHex: '#2563eb',
      size,
      price: product.price,
      image: product.coverImage,
    });
    showToast(`Added ${product.name} (${size}) to bag`);
  };

  const handleBuyStoreProductNow = (product: StoreProduct, size: SizeOption) => {
    handleAddStoreProductToCart(product, size);
    setSelectedStoreProduct(null);
    setCartOpen(true);
  };

  const handleAddProductToCart = (
    product: ProductItem,
    colorIndex: number,
    size: SizeOption
  ) => {
    const color = product.colors[colorIndex] ?? product.colors[0];
    upsertCartItem({
      key: `${product.id}__${color.name}__${size}`,
      productId: product.id,
      name: product.name,
      colorName: color.name,
      colorHex: color.hex,
      size,
      price: product.price,
      image: product.image,
    });
    showToast(`Added ${product.name} (${size}) to bag`);
  };

  const handleBuyProductNow = (
    product: ProductItem,
    colorIndex: number,
    size: SizeOption
  ) => {
    handleAddProductToCart(product, colorIndex, size);
    setCartOpen(true);
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleToggleSave = (id: string) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const savedProducts = useMemo(() => {
    const allProducts = [HERO_FEATURED_SHIRT, ...COLLECTION_PRODUCTS];
    return allProducts.filter((p) => savedIds.includes(p.id));
  }, [savedIds]);

  const selectedProductCategoryName = useMemo(() => {
    if (!selectedStoreProduct?.categoryId) return 'Collection';
    return (
      storeCategories.find((c) => c.id === selectedStoreProduct.categoryId)?.name ??
      'Collection'
    );
  }, [selectedStoreProduct, storeCategories]);

  if (routeIsAdmin) {
    return <AdminPanel onBackToStore={() => navigateTo('/')} />;
  }

  return (
    <div
      className={`min-h-screen transition-colors duration-500 ${
        themeMode === 'night' ? 'bg-[#0d0a14] text-white' : 'bg-[#f4f8ff] text-[#18181b]'
      }`}
    >
      <Header
        themeMode={themeMode}
        activeCategory={activeCategory}
        onSelectCategory={(cat) => {
          setActiveCategory(cat);
          if (cat === 'Home') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            scrollToSection('products');
          }
        }}
        cartCount={cartCount}
        savedCount={savedIds.length}
        onOpenCart={() => setCartOpen(true)}
        onOpenSaved={() => setSavedOpen(true)}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim().length === 1) {
            scrollToSection('products');
          }
        }}
      />

      <main>
        <HeroSection
          themeMode={themeMode}
          onToggleThemeMode={setThemeMode}
          onExplore3D={() => scrollToSection('models-3d')}
          onOpenLookbook={() => setQuickViewProduct(HERO_FEATURED_SHIRT)}
        />

        <ModelShowcaseSection models={CLOTH_3D_MODELS} />

        <StoreProductsSection
          categories={storeCategories}
          products={storeProducts}
          loading={storeLoading}
          error={storeError}
          searchQuery={searchQuery}
          onSelectProduct={setSelectedStoreProduct}
          onQuickAdd={(prod) => handleAddStoreProductToCart(prod, 'M')}
          onOpenAdmin={() => navigateTo('/admin')}
        />
      </main>

      <footer className="border-t border-[#fce7f3] bg-white px-5 py-8 text-[#475569] sm:px-8 lg:px-12">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-[#fdeaf2]">
              <img
                src={KENO_LOGO_URL}
                alt="Keno Store"
                className="h-6 w-6 object-contain mix-blend-multiply"
              />
            </span>
            <span className="font-display text-sm font-extrabold text-[#18181b]">
              Keno Store<span className="text-[#ec4899]">.</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('/admin')}
            className="glass-btn glass-btn-blue-liquid rounded-xl px-4 py-2 text-[11px] font-bold uppercase tracking-[0.14em]"
          >
            Admin
          </button>
        </div>
      </footer>

      <ProductDetailModal
        product={selectedStoreProduct}
        categoryName={selectedProductCategoryName}
        onClose={() => setSelectedStoreProduct(null)}
        onAddToBag={handleAddStoreProductToCart}
        onBuyNow={handleBuyStoreProductNow}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
      />

      <SavedDrawer
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        products={savedProducts}
        onToggleSave={handleToggleSave}
        onMoveToCart={(product, colorIdx, sz) => {
          handleAddProductToCart(product, colorIdx, sz);
          setSavedOpen(false);
          setCartOpen(true);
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
  );
}
