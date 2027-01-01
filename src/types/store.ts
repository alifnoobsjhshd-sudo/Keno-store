export type ProductVisibility = 'public' | 'private';

export interface ProductColorVariant {
  id: string;
  name: string;
  hex: string;
  imageUrl: string;
}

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
  sizes: string[];
  colorVariants: ProductColorVariant[];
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

export type CustomerAuthProvider = 'email' | 'google' | 'facebook';

export interface CustomerUser {
  id: string;
  email: string;
  name: string;
  provider: CustomerAuthProvider;
  avatarUrl: string | null;
  createdAt: string;
}

export interface CustomerAuthStatus {
  authenticated: boolean;
  user: CustomerUser | null;
  providers: {
    google: boolean;
    facebook: boolean;
  };
}

export type DeliveryArea = 'inside_dhaka' | 'outside_dhaka' | 'confirm_on_call';
export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface OrderItem {
  key: string;
  productId: string;
  name: string;
  size: string;
  colorName: string;
  colorHex: string;
  price: number;
  quantity: number;
  image: string;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  phone: string;
  division: string;
  district: string;
  upazila: string;
  postcode: string;
  deliveryArea: DeliveryArea;
  deliveryAddress: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  emailSentCustomer: boolean;
  emailSentStore: boolean;
  createdAt: string;
  updatedAt: string;
}
