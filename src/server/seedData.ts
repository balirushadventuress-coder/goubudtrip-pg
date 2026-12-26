import { SITE_CONFIG } from '../shared/siteConfig';
import { AppSettings, CatalogAddon, CatalogTour, CatalogVehicle } from '../shared/types';
import { TOUR_PACKAGES } from '../data/packages';
import { CARS } from '../data/cars';

const SEED_TIMESTAMP = '2026-12-25T00:00:00.000Z';

const VEHICLE_DEFAULTS: Record<string, { capacity: number; priceUsdPerDay: number; transmission: string }> = {
  veloz: { capacity: 6, priceUsdPerDay: 45, transmission: 'Automatic' },
  innova: { capacity: 7, priceUsdPerDay: 60, transmission: 'Automatic' },
  zenix: { capacity: 7, priceUsdPerDay: 75, transmission: 'Automatic Hybrid' },
  alphard: { capacity: 6, priceUsdPerDay: 140, transmission: 'Automatic' },
  hiace: { capacity: 14, priceUsdPerDay: 110, transmission: 'Manual' },
  bus: { capacity: 28, priceUsdPerDay: 180, transmission: 'Manual' },
};

export function getSeedTours(): CatalogTour[] {
  return TOUR_PACKAGES.map((pkg, idx) => ({
    id: pkg.id,
    slug: pkg.id,
    title: pkg.title,
    titleEn: pkg.titleEn,
    tag: pkg.tag,
    duration: pkg.duration,
    durationEn: pkg.durationEn,
    priceUsd: pkg.price,
    priceNote: pkg.priceNote,
    priceNoteEn: pkg.priceNoteEn,
    rating: pkg.rating,
    reviewsCount: pkg.reviewsCount,
    imageUrl: pkg.image,
    description: pkg.description,
    descriptionEn: pkg.descriptionEn,
    destinations: [...pkg.destinations],
    inclusions: [...pkg.inclusions],
    inclusionsEn: [...pkg.inclusionsEn],
    exclusions: pkg.exclusions ? [...pkg.exclusions] : [],
    exclusionsEn: pkg.exclusionsEn ? [...pkg.exclusionsEn] : [],
    extraHourNote: pkg.extraHourNote || '',
    extraHourNoteEn: pkg.extraHourNoteEn || '',
    ctaText: pkg.ctaText || 'BOOK YOUR TOUR',
    ctaTextEn: pkg.ctaTextEn || 'BOOK YOUR TOUR',
    surchargeNote: pkg.surchargeNote || '',
    surchargeNoteEn: pkg.surchargeNoteEn || '',
    itinerary: pkg.itinerary.map((step) => ({ ...step })),
    isActive: true,
    sortOrder: idx + 1,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
  }));
}

export function getSeedVehicles(): CatalogVehicle[] {
  return CARS.map((car, idx) => {
    const defaults = VEHICLE_DEFAULTS[car.id] || {
      capacity: 5,
      priceUsdPerDay: 45,
      transmission: 'Automatic',
    };
    return {
      id: car.id,
      name: car.name,
      imageUrl: car.imageUrl,
      capacity: defaults.capacity,
      priceUsdPerDay: defaults.priceUsdPerDay,
      priceNote: '/ hari (dengan driver)',
      transmission: defaults.transmission,
      isActive: true,
      sortOrder: idx + 1,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    };
  });
}

export function getSeedAddons(): CatalogAddon[] {
  return [
    {
      id: 'baby-car-seat',
      name: 'Baby Car Seat',
      nameEn: 'Baby Car Seat',
      description: 'Kursi keselamatan bayi/anak yang nyaman selama perjalanan.',
      priceUsd: 5,
      pricingUnit: 'per_car',
      isActive: true,
      sortOrder: 1,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: 'photo-video-guide',
      name: 'Dokumentasi Foto & Video',
      nameEn: 'Photo & Video Documentation',
      description: 'Bantuan pengambilan foto & video selama rute tour.',
      priceUsd: 25,
      pricingUnit: 'per_booking',
      isActive: true,
      sortOrder: 2,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
    {
      id: 'airport-transfer',
      name: 'Antar / Jemput Bandara DPS',
      nameEn: 'DPS Airport Transfer',
      description: 'Tambahan layanan antar atau jemput satu arah ke Bandara Ngurah Rai.',
      priceUsd: 20,
      pricingUnit: 'per_car',
      isActive: true,
      sortOrder: 3,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
    },
  ];
}

export function getSeedSettings(): AppSettings {
  return {
    brandName: SITE_CONFIG.brandName,
    usdToIdrRate: SITE_CONFIG.defaultUsdToIdrRate,
    defaultDpPercentage: SITE_CONFIG.defaultDpPercentage,
    adminWhatsapp: SITE_CONFIG.operationalWhatsapp,
    updatedAt: SEED_TIMESTAMP,
  };
}
