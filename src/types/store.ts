export type ProductVisibility = 'public' | 'private';

export interface StoreCategory {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoreProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  coverImage: string;
  galleryImages: string[];
  videoUrl: string | null;
  categoryId: string | null;
  visibility: ProductVisibility;
  createdAt: string;
  updatedAt: string;
}

export interface StorefrontPayload {
  categories: StoreCategory[];
  products: StoreProduct[];
}

export interface AdminAuthStatus {
  envConfigured: boolean;
  setupRequired: boolean;
  authenticated: boolean;
}
