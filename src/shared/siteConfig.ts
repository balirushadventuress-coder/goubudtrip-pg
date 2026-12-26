export interface EnabledModules {
  tours: boolean;
  rental: boolean;
  addons: boolean;
  bookings: boolean;
  settings: boolean;
}

export interface SiteConfig {
  brandName: string;
  adminSubtitle: string;
  workerName: string;
  orderIdPrefix: string;
  productionDomain: string;
  allowedOrigins: readonly string[];
  d1DatabaseName: string;
  adminNotificationEmail: string;
  resendFrom: string;
  operationalWhatsapp: string;
  operationalWhatsappDisplay: string;
  defaultUsdToIdrRate: number;
  defaultDpPercentage: number;
  adminAccentColor: string;
  modules: EnabledModules;
}

export const SITE_CONFIG: SiteConfig = {
  brandName: 'Ubudtrip',
  adminSubtitle: 'ubudtrip',
  workerName: 'goubudtrip-pg',
  orderIdPrefix: 'UBD',
  productionDomain: 'https://goubudtrip.biz.id',
  allowedOrigins: [
    'https://goubudtrip.biz.id',
    'https://www.goubudtrip.biz.id',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:8787',
  ],
  d1DatabaseName: 'ubud-booking-db',
  adminNotificationEmail: 'nusawebworks@gmail.com',
  resendFrom: 'Goubudtrip <booking@goubudtrip.biz.id>',
  operationalWhatsapp: '6289682788430',
  operationalWhatsappDisplay: '+62 896-8278-8430',
  defaultUsdToIdrRate: 16000,
  defaultDpPercentage: 30,
  adminAccentColor: '#0369a1',
  modules: {
    tours: true,
    rental: true,
    addons: true,
    bookings: true,
    settings: true,
  },
};

export function resolveCorsOrigin(originHeader: string | null): string {
  if (!originHeader) return SITE_CONFIG.allowedOrigins[0];
  if (SITE_CONFIG.allowedOrigins.includes(originHeader)) {
    return originHeader;
  }
  return SITE_CONFIG.allowedOrigins[0];
}

export function sanitizeExternalUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeWhatsappNumber(raw: string | undefined | null): string {
  if (!raw) return SITE_CONFIG.operationalWhatsapp;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return SITE_CONFIG.operationalWhatsapp;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}
