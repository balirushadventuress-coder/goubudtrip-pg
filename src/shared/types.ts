export type DbMode = 'd1' | 'memory';

export type BookingItemType = 'tour' | 'vehicle';
export type PaymentType = 'dp' | 'full';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
export type BookingStatus = 'new' | 'confirmed' | 'completed' | 'cancelled';

export interface ItineraryItem {
  time: string;
  activity: string;
  activityEn: string;
}

export interface CatalogTour {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  tag: string;
  duration: string;
  durationEn: string;
  priceUsd: number;
  priceNote: string;
  priceNoteEn: string;
  rating: number;
  reviewsCount: number;
  imageUrl: string;
  description: string;
  descriptionEn: string;
  destinations: string[];
  inclusions: string[];
  inclusionsEn: string[];
  exclusions: string[];
  exclusionsEn: string[];
  extraHourNote: string;
  extraHourNoteEn: string;
  ctaText: string;
  ctaTextEn: string;
  surchargeNote: string;
  surchargeNoteEn: string;
  itinerary: ItineraryItem[];
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogVehicle {
  id: string;
  name: string;
  imageUrl: string;
  capacity: number;
  priceUsdPerDay: number;
  priceNote: string;
  transmission: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogAddon {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  priceUsd: number;
  pricingUnit: 'per_booking' | 'per_guest' | 'per_car';
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface BookingAddonSnapshot {
  id: string;
  name: string;
  priceUsd: number;
  pricingUnit: 'per_booking' | 'per_guest' | 'per_car';
  quantity: number;
  subtotalUsd: number;
}

export interface BookingRecord {
  orderId: string;
  itemType: BookingItemType;
  itemId: string;
  itemTitle: string;
  tourDate: string;
  guestName: string;
  guestEmail: string;
  guestWhatsapp: string;
  guestCount: number;
  carsCount: number;
  pickupLocation: string;
  specialNotes: string;
  addons: BookingAddonSnapshot[];
  baseTotalUsd: number;
  addonsTotalUsd: number;
  totalUsd: number;
  usdToIdrRate: number;
  totalIdr: number;
  paymentType: PaymentType;
  dpPercentage: number;
  amountDueIdr: number;
  remainingBalanceIdr: number;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  midtransToken: string | null;
  midtransRedirectUrl: string | null;
  midtransTransactionStatus: string | null;
  midtransPaymentType: string | null;
  midtransFraudStatus: string | null;
  emailSentAt: string | null;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  brandName: string;
  usdToIdrRate: number;
  defaultDpPercentage: number;
  adminWhatsapp: string;
  updatedAt: string;
}

export interface PublicCatalogResponse {
  tours: CatalogTour[];
  vehicles: CatalogVehicle[];
  addons: CatalogAddon[];
  settings: AppSettings;
  dbMode: DbMode;
}

export interface PaymentConfigResponse {
  enabled: boolean;
  clientKey: string;
  isProduction: boolean;
  snapJsUrl: string;
  usdToIdrRate: number;
  defaultDpPercentage: number;
  brandName: string;
  adminWhatsapp: string;
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  passwordSalt: string;
  iterations: number;
  createdAt: string;
}

export interface AdminSessionRecord {
  tokenHash: string;
  userId: string;
  email: string;
  name: string;
  expiresAt: string;
  createdAt: string;
}

export interface AdminAuthStatusResponse {
  setupRequired: boolean;
  setupLockedByEnv: boolean;
  hasAdminUsers: boolean;
  authenticated: boolean;
  dbMode: DbMode;
  user: { id: string; email: string; name: string } | null;
}

export interface BookingSummaryMetrics {
  totalBookings: number;
  paidBookings: number;
  pendingBookings: number;
  totalPaidRevenueIdr: number;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  exec(query: string): Promise<unknown>;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
}

export interface RuntimeEnv {
  BOOKING_DB?: D1DatabaseLike;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  ADMIN_PASSWORD?: string;
  ADMIN_EMAIL?: string;
  MIDTRANS_CLIENT_KEY?: string;
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_IS_PRODUCTION?: string;
  MIDTRANS_MERCHANT_ID?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  [key: string]: unknown;
}
