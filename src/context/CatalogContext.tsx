import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TOUR_PACKAGES } from '../data/packages';
import { CARS, CarType } from '../data/cars';
import { TourPackage } from '../types';
import { SITE_CONFIG, sanitizeExternalUrl } from '../shared/siteConfig';
import {
  AppSettings,
  CatalogAddon,
  CatalogTour,
  CatalogVehicle,
  DbMode,
  PublicCatalogResponse,
} from '../shared/types';

function mapCatalogTourToPackage(t: CatalogTour): TourPackage {
  return {
    id: t.slug || t.id,
    title: t.title,
    titleEn: t.titleEn || t.title,
    tag: t.tag,
    duration: t.duration,
    durationEn: t.durationEn || t.duration,
    price: t.priceUsd,
    priceFormatted: `USD $${t.priceUsd}`,
    priceNote: t.priceNote,
    priceNoteEn: t.priceNoteEn || t.priceNote,
    rating: t.rating,
    reviewsCount: t.reviewsCount,
    image: sanitizeExternalUrl(t.imageUrl),
    description: t.description,
    descriptionEn: t.descriptionEn || t.description,
    destinations: t.destinations,
    inclusions: t.inclusions,
    inclusionsEn: t.inclusionsEn.length ? t.inclusionsEn : t.inclusions,
    exclusions: t.exclusions,
    exclusionsEn: t.exclusionsEn.length ? t.exclusionsEn : t.exclusions,
    extraHourNote: t.extraHourNote || undefined,
    extraHourNoteEn: t.extraHourNoteEn || undefined,
    ctaText: t.ctaText || undefined,
    ctaTextEn: t.ctaTextEn || undefined,
    surchargeNote: t.surchargeNote || undefined,
    surchargeNoteEn: t.surchargeNoteEn || undefined,
    itinerary: t.itinerary,
  };
}

function mapCatalogVehicleToCar(v: CatalogVehicle): CarType {
  return {
    id: v.id,
    name: v.name,
    imageUrl: sanitizeExternalUrl(v.imageUrl),
    capacity: v.capacity,
    priceUsdPerDay: v.priceUsdPerDay,
  };
}

export interface ExtendedCarType extends CarType {
  capacity?: number;
  priceUsdPerDay?: number;
}

interface CatalogContextValue {
  tours: TourPackage[];
  vehicles: ExtendedCarType[];
  addons: CatalogAddon[];
  settings: AppSettings;
  dbMode: DbMode;
  synced: boolean;
  refreshCatalog: () => Promise<void>;
}

const defaultSettings: AppSettings = {
  brandName: SITE_CONFIG.brandName,
  usdToIdrRate: SITE_CONFIG.defaultUsdToIdrRate,
  defaultDpPercentage: SITE_CONFIG.defaultDpPercentage,
  adminWhatsapp: SITE_CONFIG.operationalWhatsapp,
  updatedAt: '',
};

const CatalogContext = createContext<CatalogContextValue>({
  tours: TOUR_PACKAGES,
  vehicles: CARS,
  addons: [],
  settings: defaultSettings,
  dbMode: 'memory',
  synced: false,
  refreshCatalog: async () => {},
});

export const CatalogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [tours, setTours] = useState<TourPackage[]>(TOUR_PACKAGES);
  const [vehicles, setVehicles] = useState<ExtendedCarType[]>(CARS);
  const [addons, setAddons] = useState<CatalogAddon[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [dbMode, setDbMode] = useState<DbMode>('memory');
  const [synced, setSynced] = useState(false);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as PublicCatalogResponse;
      if (Array.isArray(data.tours)) {
        setTours(data.tours.map(mapCatalogTourToPackage));
      }
      if (Array.isArray(data.vehicles)) {
        setVehicles(data.vehicles.map(mapCatalogVehicleToCar));
      }
      if (Array.isArray(data.addons)) {
        setAddons(data.addons);
      }
      if (data.settings) {
        setSettings(data.settings);
      }
      if (data.dbMode) {
        setDbMode(data.dbMode);
      }
      setSynced(true);
    } catch {
      // Keep local fallback seamlessly if API is unreachable during offline preview
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  return (
    <CatalogContext.Provider
      value={{
        tours,
        vehicles,
        addons,
        settings,
        dbMode,
        synced,
        refreshCatalog,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
};

export function useCatalog(): CatalogContextValue {
  return useContext(CatalogContext);
}
