import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  ImagePlus,
  Lock,
  LogOut,
  Mail,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { KENO_LOGO_URL } from '../data/catalog';
import { formatTaka } from '../utils/currency';
import {
  ApiError,
  createAdminCategory,
  createAdminProduct,
  deleteAdminCategory,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminOrders,
  fetchAdminProducts,
  fetchAdminStatus,
  loginAdmin,
  logoutAdmin,
  renameAdminCategory,
  reorderAdminCategories,
  setupAdminPassword,
  updateAdminOrderStatus,
  updateAdminProduct,
  uploadAdminMedia,
} from '../services/storeApi';
import type {
  AdminAuthStatus,
  OrderStatus,
  ProductColorVariant,
  ProductVisibility,
  StoreCategory,
  StoreOrder,
  StoreProduct,
} from '../types/store';

interface AdminPanelProps {
  onBackToStore: () => void;
}

type AdminTab = 'categories' | 'products' | 'orders';

const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'];

interface ProductDraft {
  id?: string;
  name: string;
  description: string;
  price: string;
  coverImage: string;
  galleryImages: string[];
  videoUrl: string;
  categoryId: string;
  visibility: ProductVisibility;
  sizes: string[];
  colorVariants: ProductColorVariant[];
}

const EMPTY_DRAFT: ProductDraft = {
  name: '',
  description: '',
  price: '',
  coverImage: '',
  galleryImages: [],
  videoUrl: '',
  categoryId: '',
  visibility: 'public',
  sizes: [],
  colorVariants: [],
};

function formatPrice(value: number): string {
  return formatTaka(value);
}

function makeVariantId(): string {
  return `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function AdminPanel({ onBackToStore }: AdminPanelProps) {
  // Keep admin bearer token strictly in React memory (never persisted to localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Login / First-run setup form state
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('categories');
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Category UI state
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<StoreCategory | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryError, setEditCategoryError] = useState<string | null>(null);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState(false);
  const [categorySaving, setCategorySaving] = useState(false);

  // Drag-and-drop state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Product modal state
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [draft, setDraft] = useState<ProductDraft>(EMPTY_DRAFT);
  const [galleryUrlInput, setGalleryUrlInput] = useState('');
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(null);
  const [productSaving, setProductSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [confirmDeleteProd, setConfirmDeleteProd] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const handleAuthExpired = useCallback((err: unknown): boolean => {
    if (err instanceof ApiError && err.status === 401) {
      setProductModalOpen(false);
      setEditingCategory(null);
      setToken(null);
      setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
      setAuthError('Session expired. Please sign in again.');
      return true;
    }
    return false;
  }, []);

  const loadAdminData = useCallback(async (activeToken: string) => {
    setDataLoading(true);
    setBannerError(null);
    try {
      const [cats, prods, ords] = await Promise.all([
        fetchAdminCategories(activeToken),
        fetchAdminProducts(activeToken),
        fetchAdminOrders(activeToken),
      ]);
      setCategories(cats);
      setProducts(prods);
      setOrders(ords);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      const msg = err instanceof Error ? err.message : 'Could not load store data.';
      setBannerError(msg);
    } finally {
      setDataLoading(false);
    }
  }, [handleAuthExpired]);

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!token) return;
    setUpdatingOrderId(orderId);
    setBannerError(null);
    try {
      const updated = await updateAdminOrderStatus(token, orderId, status);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      const label = status.charAt(0).toUpperCase() + status.slice(1);
      showToast(`${updated.orderNumber} marked ${label}`);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setBannerError(err instanceof Error ? err.message : 'Could not update order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await fetchAdminStatus(token);
        if (!active) return;
        setAuthStatus(status);
        if (status.authenticated && token) {
          await loadAdminData(token);
        }
      } catch (err) {
        if (active) {
          setAuthError(
            err instanceof Error ? err.message : 'Could not connect to server.'
          );
        }
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, loadAdminData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passwordInput.trim();
    if (!trimmed) {
      setAuthError('Please enter your admin password.');
      return;
    }

    if (authStatus?.setupRequired) {
      if (trimmed.length < 6) {
        setAuthError('Password must be at least 6 characters.');
        return;
      }
      if (trimmed !== confirmPasswordInput.trim()) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const result = authStatus?.setupRequired
        ? await setupAdminPassword(trimmed)
        : await loginAdmin(trimmed);

      setToken(result.token);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthStatus({
        envConfigured: Boolean(authStatus?.envConfigured),
        setupRequired: false,
        authenticated: true,
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin(token);
    setToken(null);
    setCategories([]);
    setProducts([]);
    setOrders([]);
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
  };

  // --- CATEGORY ACTIONS ---
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError('Please enter a category name.');
      return;
    }
    setCategorySaving(true);
    setCategoryError(null);
    setBannerError(null);
    try {
      const created = await createAdminCategory(token, trimmed);
      setCategories((prev) => [...prev, created]);
      setNewCategoryName('');
      setAddingCategory(false);
      showToast(`Added "${created.name}"`);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setCategoryError(err instanceof Error ? err.message : 'Could not add category.');
    } finally {
      setCategorySaving(false);
    }
  };

  const openEditCategory = (cat: StoreCategory) => {
    setEditingCategory(cat);
    setEditCategoryName(cat.name);
    setEditCategoryError(null);
    setConfirmDeleteCat(false);
  };

  const handleRenameCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editingCategory) return;
    const trimmed = editCategoryName.trim();
    if (!trimmed) {
      setEditCategoryError('Category name cannot be empty.');
      return;
    }
    setCategorySaving(true);
    setEditCategoryError(null);
    setBannerError(null);
    try {
      const updated = await renameAdminCategory(token, editingCategory.id, trimmed);
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditingCategory(null);
      showToast(`Renamed to "${updated.name}"`);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setEditCategoryError(err instanceof Error ? err.message : 'Could not rename category.');
    } finally {
      setCategorySaving(false);
    }
  };

  const handleDeleteCategory = async () => {
    if (!token || !editingCategory) return;
    setCategorySaving(true);
    setEditCategoryError(null);
    setBannerError(null);
    try {
      const removedName = editingCategory.name;
      const removedId = editingCategory.id;
      await deleteAdminCategory(token, removedId);
      setCategories((prev) =>
        prev.filter((c) => c.id !== removedId).map((c, idx) => ({ ...c, sortOrder: idx }))
      );
      setProducts((prev) =>
        prev.map((p) => (p.categoryId === removedId ? { ...p, categoryId: null } : p))
      );
      setEditingCategory(null);
      setConfirmDeleteCat(false);
      showToast(`Deleted "${removedName}"`);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setEditCategoryError(err instanceof Error ? err.message : 'Could not delete category.');
    } finally {
      setCategorySaving(false);
    }
  };

  const persistCategoryOrder = async (nextList: StoreCategory[]) => {
    if (!token) return;
    const previous = categories;
    setCategories(nextList.map((c, i) => ({ ...c, sortOrder: i })));
    try {
      const saved = await reorderAdminCategories(
        token,
        nextList.map((c) => c.id)
      );
      setCategories(saved);
      showToast('Category order saved');
    } catch (err) {
      setCategories(previous);
      if (handleAuthExpired(err)) return;
      setBannerError(err instanceof Error ? err.message : 'Could not save order.');
    }
  };

  const handleDropCategory = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = categories.findIndex((c) => c.id === draggedId);
    const toIdx = categories.findIndex((c) => c.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const next = [...categories];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedId(null);
    setDragOverId(null);
    void persistCategoryOrder(next);
  };

  const handleMoveCategory = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= categories.length) return;
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    void persistCategoryOrder(next);
  };

  // --- PRODUCT ACTIONS ---
  const openAddProductModal = () => {
    setDraft({
      ...EMPTY_DRAFT,
      categoryId: categories[0]?.id ?? '',
      sizes: [],
      colorVariants: [],
    });
    setGalleryUrlInput('');
    setCustomSizeInput('');
    setConfirmDeleteProd(false);
    setModalError(null);
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: StoreProduct) => {
    setDraft({
      id: prod.id,
      name: prod.name,
      description: prod.description,
      price: String(prod.price),
      coverImage: prod.coverImage,
      galleryImages: [...prod.galleryImages],
      videoUrl: prod.videoUrl ?? '',
      categoryId: prod.categoryId ?? '',
      visibility: prod.visibility,
      sizes: Array.isArray(prod.sizes) ? [...prod.sizes] : [],
      colorVariants: Array.isArray(prod.colorVariants)
        ? prod.colorVariants.map((v) => ({ ...v }))
        : [],
    });
    setGalleryUrlInput('');
    setCustomSizeInput('');
    setConfirmDeleteProd(false);
    setModalError(null);
    setProductModalOpen(true);
  };

  const handleUploadCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    setUploadingCover(true);
    setModalError(null);
    try {
      const uploaded = await uploadAdminMedia(token, file);
      if (uploaded.kind !== 'image') {
        setModalError('Cover picture must be an image file (JPG, PNG, WebP, or GIF).');
        return;
      }
      setDraft((prev) => ({ ...prev, coverImage: uploaded.url }));
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setModalError(err instanceof Error ? err.message : 'Cover upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleUploadGalleryFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (!files.length || !token) return;
    setUploadingGallery(true);
    setModalError(null);
    try {
      const urls: string[] = [];
      for (const file of files) {
        const uploaded = await uploadAdminMedia(token, file);
        if (uploaded.kind === 'image') {
          urls.push(uploaded.url);
        }
      }
      if (urls.length === 0) {
        setModalError('Gallery photos must be JPG, PNG, WebP, or GIF image files.');
        return;
      }
      setDraft((prev) => ({
        ...prev,
        galleryImages: [...prev.galleryImages, ...urls].slice(0, 20),
      }));
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setModalError(err instanceof Error ? err.message : 'Gallery upload failed.');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleUploadVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    setUploadingVideo(true);
    setModalError(null);
    try {
      const uploaded = await uploadAdminMedia(token, file);
      if (uploaded.kind !== 'video') {
        setModalError('Product video must be MP4, WebM, or MOV format.');
        return;
      }
      setDraft((prev) => ({ ...prev, videoUrl: uploaded.url }));
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setModalError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleAddGalleryUrl = () => {
    const url = galleryUrlInput.trim();
    if (!url) return;
    setDraft((prev) => ({
      ...prev,
      galleryImages: [...prev.galleryImages, url].slice(0, 20),
    }));
    setGalleryUrlInput('');
  };

  const handleToggleSize = (sizeLabel: string) => {
    setDraft((prev) => {
      const exists = prev.sizes.includes(sizeLabel);
      return {
        ...prev,
        sizes: exists
          ? prev.sizes.filter((s) => s !== sizeLabel)
          : [...prev.sizes, sizeLabel].slice(0, 20),
      };
    });
  };

  const handleAddCustomSize = () => {
    const cleaned = customSizeInput.trim();
    if (!cleaned) return;
    setDraft((prev) => {
      if (prev.sizes.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
        return prev;
      }
      return { ...prev, sizes: [...prev.sizes, cleaned.slice(0, 24)].slice(0, 20) };
    });
    setCustomSizeInput('');
  };

  const handleAddColorVariant = () => {
    setDraft((prev) => ({
      ...prev,
      colorVariants: [
        ...prev.colorVariants,
        {
          id: makeVariantId(),
          name: '',
          hex: '#2563eb',
          imageUrl: '',
        },
      ].slice(0, 20),
    }));
  };

  const handleUpdateColorVariant = (
    variantId: string,
    patch: Partial<ProductColorVariant>
  ) => {
    setDraft((prev) => ({
      ...prev,
      colorVariants: prev.colorVariants.map((v) =>
        v.id === variantId ? { ...v, ...patch } : v
      ),
    }));
  };

  const handleRemoveColorVariant = (variantId: string) => {
    setDraft((prev) => ({
      ...prev,
      colorVariants: prev.colorVariants.filter((v) => v.id !== variantId),
    }));
  };

  const handleUploadVariantImage = async (
    variantId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !token) return;
    setUploadingVariantId(variantId);
    setModalError(null);
    try {
      const uploaded = await uploadAdminMedia(token, file);
      if (uploaded.kind !== 'image') {
        setModalError('Colour variant picture must be JPG, PNG, WebP, or GIF.');
        return;
      }
      handleUpdateColorVariant(variantId, { imageUrl: uploaded.url });
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setModalError(
        err instanceof Error ? err.message : 'Colour variant image upload failed.'
      );
    } finally {
      setUploadingVariantId(null);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setModalError(null);

    if (!draft.coverImage.trim()) {
      setModalError('Please upload a cover picture or paste a valid image URL.');
      return;
    }
    if (!draft.name.trim()) {
      setModalError('Please enter a product name.');
      return;
    }
    if (draft.price.trim() === '') {
      setModalError('Please enter a product price in Taka (৳).');
      return;
    }
    const priceNum = Number(draft.price);
    if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 10000000) {
      setModalError('Please enter a valid price (0 or higher).');
      return;
    }

    const cleanedVariants = draft.colorVariants
      .map((v) => ({
        id: v.id || makeVariantId(),
        name: v.name.trim(),
        hex: /^#[0-9a-fA-F]{6}$/.test(v.hex.trim()) ? v.hex.trim() : '#2563eb',
        imageUrl: v.imageUrl.trim(),
      }))
      .filter((v) => v.name.length > 0);

    setProductSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        description: draft.description.trim(),
        price: priceNum,
        coverImage: draft.coverImage.trim(),
        galleryImages: draft.galleryImages,
        videoUrl: draft.videoUrl.trim() || null,
        categoryId: draft.categoryId || null,
        visibility: draft.visibility,
        sizes: draft.sizes,
        colorVariants: cleanedVariants,
      };

      if (draft.id) {
        const updated = await updateAdminProduct(token, draft.id, payload);
        setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showToast(`Updated "${updated.name}"`);
      } else {
        const created = await createAdminProduct(token, payload);
        setProducts((prev) => [created, ...prev]);
        showToast(`Added "${created.name}"`);
      }
      setProductModalOpen(false);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setModalError(err instanceof Error ? err.message : 'Could not save product.');
    } finally {
      setProductSaving(false);
    }
  };

  const handleDeleteProduct = async () => {
    if (!token || !draft.id) return;
    setProductSaving(true);
    setModalError(null);
    try {
      const removedId = draft.id;
      const removedName = draft.name;
      await deleteAdminProduct(token, removedId);
      setProducts((prev) => prev.filter((p) => p.id !== removedId));
      setProductModalOpen(false);
      setConfirmDeleteProd(false);
      showToast(`Deleted "${removedName}"`);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setModalError(err instanceof Error ? err.message : 'Could not delete product.');
    } finally {
      setProductSaving(false);
    }
  };

  const handleQuickToggleVisibility = async (prod: StoreProduct) => {
    if (!token) return;
    const nextVis: ProductVisibility = prod.visibility === 'public' ? 'private' : 'public';
    try {
      const updated = await updateAdminProduct(token, prod.id, { visibility: nextVis });
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      showToast(`${updated.name} is now ${nextVis}`);
    } catch (err) {
      if (handleAuthExpired(err)) return;
      setBannerError(err instanceof Error ? err.message : 'Could not update visibility.');
    }
  };

  const getCategoryName = (catId: string | null) => {
    if (!catId) return 'Unassigned';
    return categories.find((c) => c.id === catId)?.name ?? 'Unassigned';
  };

  // --- LOADING STATE ---
  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fff5fa] via-[#ffffff] to-[#e8f1ff]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
      </div>
    );
  }

  // --- LOGIN / FIRST-RUN SETUP GATE ---
  if (!authStatus?.authenticated || !token) {
    const isSetup = Boolean(authStatus?.setupRequired);
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-b from-[#fff5fa] via-[#ffffff] to-[#e8f2ff] px-5 py-12 text-[#18181b]">
        {/* Ambient pink & blue studio halos */}
        <div
          className="pointer-events-none absolute -left-28 top-12 h-[380px] w-[380px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(244,114,182,0.28) 0%, rgba(255,255,255,0) 72%)',
          }}
        />
        <div
          className="pointer-events-none absolute -right-28 bottom-12 h-[420px] w-[420px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(59,130,246,0.26) 0%, rgba(255,255,255,0) 72%)',
          }}
        />

        <div className="relative z-10 w-full max-w-[430px] rounded-3xl border border-white/85 bg-white/75 p-7 shadow-[0_28px_70px_-24px_rgba(37,99,235,0.22),inset_0_1.5px_0_rgba(255,255,255,0.96)] backdrop-blur-2xl sm:p-9">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2]">
                <img
                  src={KENO_LOGO_URL}
                  alt="Keno Store"
                  className="h-8 w-8 object-contain mix-blend-multiply"
                />
              </span>
              <span className="font-display text-xl font-extrabold tracking-tight text-[#18181b]">
                Keno<span className="text-[#ec4899]">.</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onBackToStore}
              className="group glass-btn glass-btn-blue-liquid inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold uppercase tracking-[0.12em]"
            >
              <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5" />
              <span>Store</span>
            </button>
          </div>

          <div className="mb-6">
            <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563eb] to-[#0ea5e9] text-white shadow-[0_12px_24px_-10px_rgba(37,99,235,0.55)]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="font-display text-2xl font-black italic tracking-[-0.02em] text-[#18181b]">
              {isSetup ? 'Set Admin Password' : 'Admin Access'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#52525b]">
              {isSetup
                ? 'No admin_password secret is set yet. Create a password to lock this panel for first-time setup.'
                : 'Enter your admin password to manage categories, products, and media.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="admin-pw-input"
                className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]"
              >
                {isSetup ? 'New Password' : 'Admin Password'}
              </label>
              <div className="relative">
                <input
                  id="admin-pw-input"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={isSetup ? 'Minimum 6 characters' : 'Enter admin_password'}
                  autoFocus
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  className="h-12 w-full rounded-2xl border border-[#bfdbfe] bg-white/90 pl-4 pr-12 text-sm text-[#18181b] placeholder-[#94a3b8] shadow-inner focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-[#475569] transition-colors hover:bg-[#eff6ff] hover:text-[#1d4ed8]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <div>
                <label
                  htmlFor="admin-pw-confirm"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]"
                >
                  Confirm Password
                </label>
                <input
                  id="admin-pw-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="h-12 w-full rounded-2xl border border-[#bfdbfe] bg-white/90 px-4 text-sm text-[#18181b] placeholder-[#94a3b8] shadow-inner focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/25"
                />
              </div>
            )}

            {authError && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="glass-btn glass-btn-blue-liquid-active flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-xs font-bold uppercase tracking-[0.16em] disabled:opacity-60"
            >
              <span>
                {authSubmitting
                  ? 'Unlocking...'
                  : isSetup
                  ? 'Save & Unlock Admin'
                  : 'Unlock Admin Panel'}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED ADMIN DASHBOARD ---
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fff5fa] via-[#fdfdff] to-[#e9f2ff] text-[#18181b]">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-40 border-b border-white/80 bg-white/75 backdrop-blur-2xl">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#fdeaf2] sm:h-9 sm:w-9">
              <img
                src={KENO_LOGO_URL}
                alt="Keno Store"
                className="h-6 w-6 object-contain mix-blend-multiply sm:h-7 sm:w-7"
              />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-extrabold leading-tight tracking-tight sm:text-base">
                Keno <span className="text-[#db2777]">Admin</span>
              </p>
              <p className="truncate text-[10.5px] font-medium text-[#64748b] sm:text-[11px]">
                {categories.length} Cat · {products.length} Prod · {orders.length} Orders
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onBackToStore}
              className="group glass-btn glass-btn-blue-liquid inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] whitespace-nowrap sm:h-10 sm:gap-1.5 sm:px-3.5 sm:text-[11px] sm:tracking-[0.12em]"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0 group-hover:-translate-x-0.5" />
              <span className="sm:hidden">Store</span>
              <span className="hidden sm:inline">View Store</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="group glass-btn glass-btn-day inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] whitespace-nowrap sm:h-10 sm:gap-1.5 sm:px-3.5 sm:text-[11px] sm:tracking-[0.12em]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0 group-hover:translate-x-0.5" />
              <span className="sm:hidden">Exit</span>
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-3.5 py-6 sm:px-8 sm:py-10">
        {bannerError && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="rounded-lg p-1 hover:bg-rose-100"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Three Tabs: Category, Product & Orders */}
        <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-1 sm:mb-8 sm:flex-wrap sm:gap-3 sm:overflow-visible sm:pb-0">
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`glass-btn flex h-11 shrink-0 items-center gap-2 rounded-2xl px-4 text-[11px] font-bold uppercase tracking-[0.12em] sm:h-12 sm:gap-2.5 sm:px-6 sm:text-xs sm:tracking-[0.14em] ${
              activeTab === 'categories'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <span
              className={`blue-liquid-dot ${
                activeTab === 'categories' ? 'blue-liquid-dot-active' : ''
              }`}
              aria-hidden="true"
            />
            <span>Category</span>
            <span className="text-[11px] opacity-80 tabular-nums">{categories.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`glass-btn flex h-11 shrink-0 items-center gap-2 rounded-2xl px-4 text-[11px] font-bold uppercase tracking-[0.12em] sm:h-12 sm:gap-2.5 sm:px-6 sm:text-xs sm:tracking-[0.14em] ${
              activeTab === 'products'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <span
              className={`blue-liquid-dot ${
                activeTab === 'products' ? 'blue-liquid-dot-active' : ''
              }`}
              aria-hidden="true"
            />
            <span>Product</span>
            <span className="text-[11px] opacity-80 tabular-nums">{products.length}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('orders');
              if (token) void loadAdminData(token);
            }}
            className={`glass-btn flex h-11 shrink-0 items-center gap-2 rounded-2xl px-4 text-[11px] font-bold uppercase tracking-[0.12em] sm:h-12 sm:gap-2.5 sm:px-6 sm:text-xs sm:tracking-[0.14em] ${
              activeTab === 'orders'
                ? 'glass-btn-blue-liquid-active'
                : 'glass-btn-blue-liquid'
            }`}
          >
            <span
              className={`blue-liquid-dot ${
                activeTab === 'orders' ? 'blue-liquid-dot-active' : ''
              }`}
              aria-hidden="true"
            />
            <span>Orders</span>
            <span className="text-[11px] opacity-80 tabular-nums">{orders.length}</span>
          </button>
        </div>

        {/* --- TAB 1: CATEGORIES --- */}
        {activeTab === 'categories' && (
          <section className="rounded-3xl border border-white/90 bg-white/75 p-5 shadow-[0_24px_60px_-24px_rgba(37,99,235,0.16),inset_0_1.5px_0_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:p-7">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-black italic tracking-[-0.02em] text-[#18181b]">
                  Categories
                </h2>
                <p className="mt-1 text-sm text-[#64748b]">
                  Drag categories to set the exact order shown on your storefront.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAddingCategory((prev) => !prev);
                  setNewCategoryName('');
                  setCategoryError(null);
                }}
                className="group glass-btn glass-btn-blue-liquid-active inline-flex h-11 items-center gap-2 rounded-2xl px-5 text-xs font-bold uppercase tracking-[0.14em]"
              >
                <Plus className="h-4 w-4 group-hover:rotate-90" />
                <span>Add Category</span>
              </button>
            </div>

            {addingCategory && (
              <form
                onSubmit={handleAddCategory}
                noValidate
                className="animate-scale-in mb-5 space-y-2.5 rounded-2xl border border-[#bfdbfe] bg-[#eff6ff]/70 p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => {
                      setNewCategoryName(e.target.value);
                      if (categoryError) setCategoryError(null);
                    }}
                    placeholder="Enter category name (e.g., Summer Tees)"
                    autoFocus
                    maxLength={80}
                    className="h-11 flex-1 rounded-xl border border-[#bfdbfe] bg-white px-4 text-sm text-[#18181b] placeholder-[#94a3b8] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={categorySaving}
                      className="glass-btn glass-btn-blue-liquid-active h-11 rounded-xl px-5 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-50"
                    >
                      {categorySaving ? 'Adding...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCategory(false);
                        setCategoryError(null);
                      }}
                      className="glass-btn glass-btn-day h-11 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.12em]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                {categoryError && (
                  <p className="text-xs font-semibold text-rose-700">{categoryError}</p>
                )}
              </form>
            )}

            {dataLoading ? (
              <div className="flex justify-center py-14">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
              </div>
            ) : categories.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#bfdbfe] bg-[#f8fbff] px-6 py-12 text-center">
                <p className="text-sm font-semibold text-[#334155]">No categories yet</p>
                <p className="mt-1 text-xs text-[#64748b]">
                  Click &ldquo;Add Category&rdquo; above to organize your storefront.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {categories.map((cat, idx) => {
                  const isDragging = draggedId === cat.id;
                  const isOver = dragOverId === cat.id && draggedId !== cat.id;
                  const productCount = products.filter((p) => p.categoryId === cat.id).length;

                  return (
                    <li
                      key={cat.id}
                      draggable
                      onDragStart={() => setDraggedId(cat.id)}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverId !== cat.id) setDragOverId(cat.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === cat.id) setDragOverId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropCategory(cat.id);
                      }}
                      className={`group flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 transition-all duration-200 ${
                        isDragging
                          ? 'scale-[0.99] border-[#2563eb] bg-[#dbeafe]/80 opacity-60'
                          : isOver
                          ? 'border-[#2563eb] bg-[#eff6ff] shadow-[0_0_0_2px_rgba(37,99,235,0.22)]'
                          : 'border-[#e2e8f0] bg-white/95 hover:border-[#93c5fd] hover:shadow-[0_10px_24px_-16px_rgba(37,99,235,0.3)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="cursor-grab text-[#94a3b8] transition-colors group-hover:text-[#2563eb] active:cursor-grabbing"
                          title="Drag to reorder"
                        >
                          <GripVertical className="h-5 w-5" />
                        </span>
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eff6ff] text-[11px] font-bold text-[#1d4ed8] tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#18181b]">{cat.name}</p>
                          <p className="text-xs text-[#64748b] tabular-nums">
                            {productCount} {productCount === 1 ? 'product' : 'products'}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMoveCategory(idx, -1)}
                          disabled={idx === 0}
                          className="glass-btn glass-btn-blue-liquid flex h-9 w-9 items-center justify-center rounded-xl disabled:opacity-35"
                          aria-label={`Move ${cat.name} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveCategory(idx, 1)}
                          disabled={idx === categories.length - 1}
                          className="glass-btn glass-btn-blue-liquid flex h-9 w-9 items-center justify-center rounded-xl disabled:opacity-35"
                          aria-label={`Move ${cat.name} down`}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCategory(cat)}
                          className="group glass-btn glass-btn-blue-liquid flex h-9 w-9 items-center justify-center rounded-xl"
                          aria-label={`Edit ${cat.name}`}
                          title="Rename or delete category"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* --- TAB 2: PRODUCTS --- */}
        {activeTab === 'products' && (
          <section className="rounded-3xl border border-white/90 bg-white/75 p-5 shadow-[0_24px_60px_-24px_rgba(37,99,235,0.16),inset_0_1.5px_0_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:p-7">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-black italic tracking-[-0.02em] text-[#18181b]">
                  Products
                </h2>
                <p className="mt-1 text-sm text-[#64748b]">
                  Listed newest to oldest. Private products stay hidden from your storefront.
                </p>
              </div>

              <button
                type="button"
                onClick={openAddProductModal}
                className="group glass-btn glass-btn-blue-liquid-active inline-flex h-12 items-center gap-2 rounded-2xl px-5 text-xs font-bold uppercase tracking-[0.14em]"
                aria-label="Add product"
              >
                <Plus className="h-5 w-5 group-hover:rotate-90" />
                <span>Add Product</span>
              </button>
            </div>

            {dataLoading ? (
              <div className="flex justify-center py-14">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#bfdbfe] bg-[#f8fbff] px-6 py-12 text-center">
                <p className="text-sm font-semibold text-[#334155]">No products yet</p>
                <p className="mt-1 text-xs text-[#64748b]">
                  Click the + button above to add your first item.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {products.map((prod) => (
                  <li
                    key={prod.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-[#e2e8f0] bg-white/95 p-3 transition-all duration-200 hover:border-[#93c5fd] hover:shadow-[0_12px_28px_-16px_rgba(37,99,235,0.28)] sm:p-4"
                  >
                    <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
                      <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-xl bg-[#fce7f3] sm:h-20 sm:w-16">
                        <img
                          src={prod.coverImage}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                        />
                        {prod.videoUrl && (
                          <span
                            className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-md bg-[#1d4ed8]/90 text-white"
                            title="Includes video"
                          >
                            <Film className="h-3 w-3" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-[#18181b] sm:text-base">
                            {prod.name}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleQuickToggleVisibility(prod)}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] transition-colors ${
                              prod.visibility === 'public'
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title="Click to toggle Public / Private"
                          >
                            {prod.visibility}
                          </button>
                        </div>

                        <p className="mt-0.5 text-xs font-medium text-[#64748b]">
                          {getCategoryName(prod.categoryId)}
                          {prod.galleryImages.length > 0 && (
                            <> · {prod.galleryImages.length + 1} photos</>
                          )}
                          {Array.isArray(prod.colorVariants) && prod.colorVariants.length > 0 && (
                            <> · {prod.colorVariants.length} {prod.colorVariants.length === 1 ? 'colour' : 'colours'}</>
                          )}
                          {Array.isArray(prod.sizes) && prod.sizes.length > 0 && (
                            <> · {prod.sizes.length} {prod.sizes.length === 1 ? 'size' : 'sizes'}</>
                          )}
                        </p>

                        <p className="font-display mt-1 text-sm font-extrabold text-[#1d4ed8] tabular-nums">
                          {formatPrice(prod.price)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditProductModal(prod)}
                      className="glass-btn glass-btn-blue-liquid flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                      aria-label={`Edit ${prod.name}`}
                      title="Edit product details"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* --- TAB 3: ORDERS --- */}
        {activeTab === 'orders' && (() => {
          const visibleOrders =
            orderFilter === 'all'
              ? orders
              : orders.filter((o) => o.status === orderFilter);

          return (
            <section className="rounded-3xl border border-white/90 bg-white/75 p-5 shadow-[0_24px_60px_-24px_rgba(37,99,235,0.16),inset_0_1.5px_0_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:p-7">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-black italic tracking-[-0.02em] text-[#18181b]">
                    Orders
                  </h2>
                  <p className="mt-1 text-sm text-[#64748b]">
                    Latest customer orders appear first. Update status to Confirmed or Completed.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => token && void loadAdminData(token)}
                  disabled={dataLoading}
                  className="glass-btn glass-btn-blue-liquid inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {/* Filter row */}
              <div className="mb-5 flex flex-wrap gap-2">
                {(['all', 'pending', 'confirmed', 'completed', 'cancelled'] as const).map(
                  (key) => {
                    const count =
                      key === 'all'
                        ? orders.length
                        : orders.filter((o) => o.status === key).length;
                    const active = orderFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setOrderFilter(key)}
                        className={`h-9 rounded-xl border px-3.5 text-xs font-bold capitalize transition-colors ${
                          active
                            ? 'border-[#2563eb] bg-[#eff6ff] text-[#1d4ed8]'
                            : 'border-[#e2e8f0] bg-white text-[#475569] hover:border-[#bfdbfe]'
                        }`}
                      >
                        {key} ({count})
                      </button>
                    );
                  }
                )}
              </div>

              {dataLoading ? (
                <div className="flex justify-center py-14">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#3b82f6]/30 border-t-[#2563eb]" />
                </div>
              ) : visibleOrders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#bfdbfe] bg-[#f8fbff] px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-[#334155]">No orders in this view</p>
                  <p className="mt-1 text-xs text-[#64748b]">
                    New customer orders will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {visibleOrders.map((order) => {
                    const isUpdating = updatingOrderId === order.id;
                    const statusBadgeClass =
                      order.status === 'confirmed'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : order.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : order.status === 'cancelled'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200';
                    const StatusIcon =
                      order.status === 'confirmed'
                        ? CheckCircle2
                        : order.status === 'completed'
                        ? Package
                        : order.status === 'cancelled'
                        ? XCircle
                        : Clock;

                    return (
                      <article
                        key={order.id}
                        className="rounded-2xl border border-[#e2e8f0] bg-white/95 p-4 shadow-sm sm:p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e8f0] pb-3.5">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-extrabold text-[#18181b] sm:text-lg">
                                {order.orderNumber}
                              </h3>
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.06em] ${statusBadgeClass}`}
                              >
                                <StatusIcon className="h-3 w-3" />
                                {order.status}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#64748b]">
                              {new Date(order.createdAt).toLocaleString()} · Delivery fee confirmed on call
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-display text-lg font-extrabold text-[#1d4ed8] tabular-nums">
                              {formatPrice(order.total)}
                            </p>
                            <p className="inline-flex items-center gap-1 text-[11px] text-[#64748b]">
                              <Mail className="h-3 w-3" />
                              {order.emailSentStore ? 'Emails sent' : 'SMTP pending'}
                            </p>
                          </div>
                        </div>

                        {/* Customer details */}
                        <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-[#f8fafc] p-3 text-xs text-[#334155] sm:grid-cols-2">
                          <p>
                            <span className="font-bold text-[#18181b]">Customer:</span>{' '}
                            {order.customerName}
                          </p>
                          <p>
                            <span className="font-bold text-[#18181b]">Mobile:</span>{' '}
                            {order.phone}
                          </p>
                          <p>
                            <span className="font-bold text-[#18181b]">Email:</span>{' '}
                            {order.customerEmail}
                          </p>
                          {(order.division || order.district) && (
                            <p>
                              <span className="font-bold text-[#18181b]">Location:</span>{' '}
                              {[order.upazila, order.district, order.division]
                                .filter(Boolean)
                                .join(', ')}
                              {order.postcode ? ` - ${order.postcode}` : ''}
                            </p>
                          )}
                          <p className="sm:col-span-2">
                            <span className="font-bold text-[#18181b]">Address:</span>{' '}
                            {order.deliveryAddress}
                          </p>
                          {order.notes && (
                            <p className="sm:col-span-2">
                              <span className="font-bold text-[#18181b]">Notes:</span>{' '}
                              {order.notes}
                            </p>
                          )}
                        </div>

                        {/* Items */}
                        <div className="mt-3 space-y-2">
                          {order.items.map((item) => (
                            <div
                              key={`${order.id}-${item.key}`}
                              className="flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <img
                                  src={item.image}
                                  alt={item.name}
                                  className="h-10 w-9 shrink-0 rounded-lg bg-[#f1f5f9] object-cover"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-[#18181b]">
                                    {item.name}
                                  </p>
                                  <p className="flex flex-wrap items-center gap-1.5 text-[#64748b]">
                                    {item.colorName && item.colorName !== 'Standard' && (
                                      <span className="inline-flex items-center gap-1">
                                        <span
                                          className="inline-block h-2.5 w-2.5 rounded-full border border-slate-300"
                                          style={{ backgroundColor: item.colorHex || '#2563eb' }}
                                        />
                                        {item.colorName}
                                      </span>
                                    )}
                                    <span>Size {item.size}</span>
                                    <span>· Qty {item.quantity}</span>
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 font-bold text-[#18181b] tabular-nums">
                                {formatPrice(item.price * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Status actions */}
                        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[#e2e8f0] pt-3">
                          {order.status !== 'confirmed' && order.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleUpdateOrderStatus(order.id, 'confirmed')}
                              className="glass-btn glass-btn-blue-liquid-active h-9 rounded-xl px-4 text-[11px] font-bold uppercase tracking-[0.1em] disabled:opacity-50"
                            >
                              {isUpdating ? 'Saving...' : 'Mark Confirmed'}
                            </button>
                          )}
                          {order.status !== 'completed' && (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleUpdateOrderStatus(order.id, 'completed')}
                              className="inline-flex h-9 items-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              {isUpdating ? 'Saving...' : 'Mark Completed'}
                            </button>
                          )}
                          {order.status !== 'cancelled' && (
                            <button
                              type="button"
                              disabled={isUpdating}
                              onClick={() => handleUpdateOrderStatus(order.id, 'cancelled')}
                              className="inline-flex h-9 items-center rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })()}
      </main>

      {/* --- CATEGORY EDIT / DELETE MODAL --- */}
      {editingCategory && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Edit category"
        >
          <div className="animate-scale-in w-full max-w-[420px] rounded-3xl border border-white/90 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-xl font-black italic text-[#18181b]">
                Edit Category
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingCategory(null);
                  setConfirmDeleteCat(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-[#64748b] hover:bg-slate-100 hover:text-[#18181b]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRenameCategory} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="edit-cat-name"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#475569]"
                >
                  Category Name
                </label>
                <input
                  id="edit-cat-name"
                  type="text"
                  value={editCategoryName}
                  onChange={(e) => {
                    setEditCategoryName(e.target.value);
                    if (editCategoryError) setEditCategoryError(null);
                  }}
                  maxLength={80}
                  autoFocus
                  className="h-11 w-full rounded-xl border border-[#bfdbfe] bg-white px-4 text-sm text-[#18181b] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                />
              </div>

              {editCategoryError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                  {editCategoryError}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                {!confirmDeleteCat ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCat(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDeleteCategory}
                    disabled={categorySaving}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Confirm Delete</span>
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCategory(null);
                      setEditCategoryError(null);
                      setConfirmDeleteCat(false);
                    }}
                    className="glass-btn glass-btn-day h-10 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.1em]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={categorySaving}
                    className="glass-btn glass-btn-blue-liquid-active h-10 rounded-xl px-5 text-xs font-bold uppercase tracking-[0.1em] disabled:opacity-50"
                  >
                    {categorySaving ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- PRODUCT ADD / EDIT MODAL --- */}
      {productModalOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/50 p-3 backdrop-blur-sm sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={draft.id ? 'Edit product' : 'Add product'}
        >
          <div className="animate-scale-in flex max-h-[92vh] w-full max-w-[680px] flex-col overflow-hidden rounded-3xl border border-white/90 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-6 sm:py-4">
              <h3 className="font-display text-lg font-black italic text-[#18181b] sm:text-xl">
                {draft.id ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#64748b] hover:bg-slate-100 hover:text-[#18181b]"
                aria-label="Close product editor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProduct}
              noValidate
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">

              {/* Cover Picture */}
              <div>
                <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]">
                  Cover Picture *
                </label>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-2xl border border-[#bfdbfe] bg-[#eff6ff]">
                    {draft.coverImage ? (
                      <img
                        src={draft.coverImage}
                        alt="Cover preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#60a5fa]">
                        <ImagePlus className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleUploadCoverFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={uploadingCover}
                      className="glass-btn glass-btn-blue-liquid inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.1em] disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingCover ? 'Uploading...' : 'Upload Cover'}</span>
                    </button>
                    <input
                      type="text"
                      value={draft.coverImage}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, coverImage: e.target.value }))
                      }
                      placeholder="Or paste image URL (https://...)"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-[#18181b] focus:border-[#2563eb] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Multiple Gallery Pictures */}
              <div>
                <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]">
                  Additional Pictures (Gallery)
                </label>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={handleUploadGalleryFiles}
                  className="hidden"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={uploadingGallery}
                    className="glass-btn glass-btn-blue-liquid inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.1em] disabled:opacity-50"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>{uploadingGallery ? 'Uploading...' : 'Upload Photos'}</span>
                  </button>
                  <div className="flex flex-1 gap-2">
                    <input
                      type="text"
                      value={galleryUrlInput}
                      onChange={(e) => setGalleryUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddGalleryUrl();
                        }
                      }}
                      placeholder="Or paste image URL and click Add"
                      className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-[#18181b] focus:border-[#2563eb] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddGalleryUrl}
                      className="glass-btn glass-btn-day h-10 rounded-xl px-3.5 text-xs font-bold"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {draft.galleryImages.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {draft.galleryImages.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="group relative h-20 w-16 overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                      >
                        <img
                          src={imgUrl}
                          alt={`Gallery ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              galleryImages: prev.galleryImages.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-rose-600"
                          aria-label={`Remove photo ${idx + 1}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Product Video */}
              <div>
                <label className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]">
                  Product Video (Optional)
                </label>
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleUploadVideoFile}
                  className="hidden"
                />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    disabled={uploadingVideo}
                    className="glass-btn glass-btn-blue-liquid inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold uppercase tracking-[0.1em] disabled:opacity-50"
                  >
                    <Film className="h-3.5 w-3.5" />
                    <span>{uploadingVideo ? 'Uploading...' : 'Upload Video'}</span>
                  </button>
                  <input
                    type="text"
                    value={draft.videoUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, videoUrl: e.target.value }))
                    }
                    placeholder="Or paste MP4 / WebM video URL"
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-[#18181b] focus:border-[#2563eb] focus:bg-white focus:outline-none"
                  />
                </div>
                {draft.videoUrl && (
                  <div className="mt-3 flex items-start gap-3">
                    <video
                      src={draft.videoUrl}
                      controls
                      className="h-28 w-44 rounded-xl bg-black object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, videoUrl: '' }))}
                      className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remove Video</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Name & Price */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="prod-name"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]"
                  >
                    Product Name *
                  </label>
                  <input
                    id="prod-name"
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g., Classic Cotton Tee"
                    maxLength={140}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#18181b] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prod-price"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]"
                  >
                    Price (BDT ৳) *
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#1d4ed8]">
                      ৳
                    </span>
                    <input
                      id="prod-price"
                      type="number"
                      min="0"
                      step="1"
                      value={draft.price}
                      onChange={(e) => setDraft((prev) => ({ ...prev, price: e.target.value }))}
                      placeholder="1250"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3.5 text-sm text-[#18181b] tabular-nums focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                    />
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="prod-desc"
                  className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]"
                >
                  Description
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Describe the fabric, fit, and styling details..."
                  maxLength={4000}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#18181b] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                />
              </div>

              {/* Category Alignment & Public / Private Visibility */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="prod-category"
                    className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]"
                  >
                    Assign Category
                  </label>
                  <select
                    id="prod-category"
                    value={draft.categoryId}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, categoryId: e.target.value }))
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#18181b] focus:border-[#2563eb] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/20"
                  >
                    <option value="">No category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  {categories.length === 0 && (
                    <p className="mt-1 text-[11px] text-[#64748b]">
                      Tip: create categories in the Category tab anytime.
                    </p>
                  )}
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]">
                    Visibility
                  </span>
                  <div className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, visibility: 'public' }))}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-bold uppercase tracking-[0.1em] transition-all ${
                        draft.visibility === 'public'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-[#64748b] hover:text-[#18181b]'
                      }`}
                    >
                      Public
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, visibility: 'private' }))}
                      className={`flex-1 rounded-lg py-1.5 text-xs font-bold uppercase tracking-[0.1em] transition-all ${
                        draft.visibility === 'private'
                          ? 'bg-[#334155] text-white shadow-sm'
                          : 'text-[#64748b] hover:text-[#18181b]'
                      }`}
                    >
                      Private
                    </button>
                  </div>
                </div>
              </div>

              {/* Sizes */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]">
                    Available Sizes
                  </span>
                  <span className="text-[11px] text-[#64748b]">
                    {draft.sizes.length === 0
                      ? 'Defaults to S, M, L, XL if none picked'
                      : `${draft.sizes.length} selected`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PRESET_SIZES.map((sz) => {
                    const active = draft.sizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => handleToggleSize(sz)}
                        className={`h-9 rounded-xl border px-3 text-xs font-bold transition-all ${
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

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={customSizeInput}
                    onChange={(e) => setCustomSizeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomSize();
                      }
                    }}
                    placeholder="Add custom size (e.g., 32, 40, 2XL-Tall)"
                    maxLength={24}
                    className="h-9 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#18181b] focus:border-[#2563eb] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSize}
                    className="glass-btn glass-btn-day h-9 rounded-xl px-3.5 text-xs font-bold"
                  >
                    Add
                  </button>
                </div>

                {draft.sizes.filter((s) => !PRESET_SIZES.includes(s)).length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {draft.sizes
                      .filter((s) => !PRESET_SIZES.includes(s))
                      .map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => handleToggleSize(sz)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#eff6ff] px-2.5 py-1 text-xs font-bold text-[#1d4ed8] hover:bg-rose-50 hover:text-rose-700"
                          title="Click to remove size"
                        >
                          <span>{sz}</span>
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Colour Variants (Name + Swatch + Variant Picture) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#334155]">
                      Colour Variants &amp; Pictures
                    </span>
                    <span className="text-[11px] text-[#64748b]">
                      When shoppers pick a colour, the storefront switches to that colour&apos;s photo.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddColorVariant}
                    className="glass-btn glass-btn-blue-liquid inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[11px] font-bold uppercase tracking-[0.1em]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Colour</span>
                  </button>
                </div>

                {draft.colorVariants.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-4 text-center text-xs text-[#64748b]">
                    No colour variants added yet. Click &ldquo;Add Colour&rdquo; to attach colour swatches and photos.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {draft.colorVariants.map((variant, idx) => {
                      const isUploading = uploadingVariantId === variant.id;
                      const inputId = `variant-upload-${variant.id}`;
                      return (
                        <div
                          key={variant.id}
                          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-start"
                        >
                          {/* Preview Thumbnail */}
                          <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                            {variant.imageUrl ? (
                              <img
                                src={variant.imageUrl}
                                alt={variant.name || `Variant ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div
                                className="flex h-full w-full items-center justify-center text-white/90"
                                style={{ backgroundColor: variant.hex || '#2563eb' }}
                              >
                                <ImagePlus className="h-4 w-4 drop-shadow" />
                              </div>
                            )}
                          </div>

                          {/* Fields */}
                          <div className="flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="color"
                                value={/^#[0-9a-fA-F]{6}$/.test(variant.hex) ? variant.hex : '#2563eb'}
                                onChange={(e) =>
                                  handleUpdateColorVariant(variant.id, { hex: e.target.value })
                                }
                                className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
                                title="Pick colour swatch"
                                aria-label="Colour swatch"
                              />
                              <input
                                type="text"
                                value={variant.name}
                                onChange={(e) =>
                                  handleUpdateColorVariant(variant.id, { name: e.target.value })
                                }
                                placeholder="Colour name (e.g., Navy Blue)"
                                maxLength={60}
                                className="h-9 min-w-[140px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-[#18181b] focus:border-[#2563eb] focus:bg-white focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveColorVariant(variant.id)}
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                                aria-label={`Remove ${variant.name || 'colour variant'}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                id={inputId}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                onChange={(e) => handleUploadVariantImage(variant.id, e)}
                                className="hidden"
                              />
                              <label
                                htmlFor={inputId}
                                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#bfdbfe] bg-[#eff6ff] px-3 text-[11px] font-bold text-[#1d4ed8] hover:bg-[#dbeafe] ${
                                  isUploading ? 'pointer-events-none opacity-60' : ''
                                }`}
                              >
                                <Upload className="h-3.5 w-3.5" />
                                <span>{isUploading ? 'Uploading...' : 'Upload Photo'}</span>
                              </label>
                              <input
                                type="text"
                                value={variant.imageUrl}
                                onChange={(e) =>
                                  handleUpdateColorVariant(variant.id, {
                                    imageUrl: e.target.value,
                                  })
                                }
                                placeholder="Or paste variant image URL"
                                className="h-9 min-w-[160px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-[#18181b] focus:border-[#2563eb] focus:bg-white focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              </div>

              {/* Pinned footer so Save button and validation errors are always visible */}
              <div className="shrink-0 space-y-3 border-t border-slate-100 bg-white px-6 py-4">
                {modalError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700"
                  >
                    {modalError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    {draft.id &&
                      (!confirmDeleteProd ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProd(true)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Product</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleDeleteProduct}
                          disabled={productSaving}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Confirm Delete</span>
                        </button>
                      ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setProductModalOpen(false)}
                      className="glass-btn glass-btn-day h-11 rounded-xl px-5 text-xs font-bold uppercase tracking-[0.12em]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={
                        productSaving ||
                        uploadingCover ||
                        uploadingGallery ||
                        uploadingVideo ||
                        uploadingVariantId !== null
                      }
                      className="glass-btn glass-btn-blue-liquid-active h-11 rounded-xl px-6 text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-50"
                    >
                      {productSaving
                        ? 'Saving...'
                        : draft.id
                        ? 'Save Changes'
                        : 'Add Product'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="animate-scale-in fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/25 bg-[#0f172a]/90 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <Check className="h-3.5 w-3.5 text-[#38bdf8]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
