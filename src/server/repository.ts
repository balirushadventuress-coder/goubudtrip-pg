import {
  AdminSessionRecord,
  AdminUserRow,
  AppSettings,
  BookingAddonSnapshot,
  BookingRecord,
  BookingStatus,
  BookingSummaryMetrics,
  CatalogAddon,
  CatalogTour,
  CatalogVehicle,
  D1DatabaseLike,
  DbMode,
  PaymentStatus,
  RuntimeEnv,
} from '../shared/types';
import { getSeedAddons, getSeedSettings, getSeedTours, getSeedVehicles } from './seedData';

export interface DeleteResult {
  deleted: boolean;
  softDisabled: boolean;
  reason?: string;
}

export interface BookingRepository {
  readonly mode: DbMode;
  ensureReady(): Promise<void>;

  // Auth & sessions
  countAdminUsers(): Promise<number>;
  findAdminByEmail(email: string): Promise<AdminUserRow | null>;
  createAdminUser(user: AdminUserRow): Promise<void>;
  createSession(session: AdminSessionRecord): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;

  // Settings
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<Pick<AppSettings, 'brandName' | 'usdToIdrRate' | 'defaultDpPercentage' | 'adminWhatsapp'>>): Promise<AppSettings>;

  // Tours
  listTours(activeOnly: boolean): Promise<CatalogTour[]>;
  getTourById(id: string): Promise<CatalogTour | null>;
  createTour(tour: CatalogTour): Promise<CatalogTour>;
  updateTour(id: string, patch: Partial<CatalogTour>): Promise<CatalogTour | null>;
  deleteTour(id: string): Promise<DeleteResult>;

  // Vehicles
  listVehicles(activeOnly: boolean): Promise<CatalogVehicle[]>;
  getVehicleById(id: string): Promise<CatalogVehicle | null>;
  createVehicle(vehicle: CatalogVehicle): Promise<CatalogVehicle>;
  updateVehicle(id: string, patch: Partial<CatalogVehicle>): Promise<CatalogVehicle | null>;
  deleteVehicle(id: string): Promise<DeleteResult>;

  // Add-ons
  listAddons(activeOnly: boolean): Promise<CatalogAddon[]>;
  getAddonById(id: string): Promise<CatalogAddon | null>;
  createAddon(addon: CatalogAddon): Promise<CatalogAddon>;
  updateAddon(id: string, patch: Partial<CatalogAddon>): Promise<CatalogAddon | null>;
  deleteAddon(id: string): Promise<DeleteResult>;

  // Bookings
  createBooking(booking: BookingRecord): Promise<BookingRecord>;
  getBookingByOrderId(orderId: string): Promise<BookingRecord | null>;
  listBookings(filters?: {
    search?: string;
    paymentStatus?: string;
    bookingStatus?: string;
  }): Promise<{ bookings: BookingRecord[]; summary: BookingSummaryMetrics }>;
  updateBooking(
    orderId: string,
    patch: Partial<
      Pick<
        BookingRecord,
        | 'paymentStatus'
        | 'bookingStatus'
        | 'midtransToken'
        | 'midtransRedirectUrl'
        | 'midtransTransactionStatus'
        | 'midtransPaymentType'
        | 'midtransFraudStatus'
        | 'emailSentAt'
        | 'adminNotes'
      >
    >
  ): Promise<BookingRecord | null>;
  markEmailSentIfUnset(orderId: string, timestamp: string): Promise<boolean>;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function computeSummary(bookings: BookingRecord[]): BookingSummaryMetrics {
  let paidBookings = 0;
  let pendingBookings = 0;
  let totalPaidRevenueIdr = 0;
  for (const b of bookings) {
    if (b.paymentStatus === 'paid') {
      paidBookings++;
      totalPaidRevenueIdr += b.amountDueIdr;
    } else if (b.paymentStatus === 'pending') {
      pendingBookings++;
    }
  }
  return {
    totalBookings: bookings.length,
    paidBookings,
    pendingBookings,
    totalPaidRevenueIdr,
  };
}

function rowToTour(row: Record<string, unknown>): CatalogTour {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    titleEn: String(row.title_en),
    tag: String(row.tag || ''),
    duration: String(row.duration || ''),
    durationEn: String(row.duration_en || ''),
    priceUsd: Number(row.price_usd || 0),
    priceNote: String(row.price_note || ''),
    priceNoteEn: String(row.price_note_en || ''),
    rating: Number(row.rating || 5),
    reviewsCount: Number(row.reviews_count || 0),
    imageUrl: String(row.image_url || ''),
    description: String(row.description || ''),
    descriptionEn: String(row.description_en || ''),
    destinations: safeJsonParse<string[]>(row.destinations_json, []),
    inclusions: safeJsonParse<string[]>(row.inclusions_json, []),
    inclusionsEn: safeJsonParse<string[]>(row.inclusions_en_json, []),
    exclusions: safeJsonParse<string[]>(row.exclusions_json, []),
    exclusionsEn: safeJsonParse<string[]>(row.exclusions_en_json, []),
    extraHourNote: String(row.extra_hour_note || ''),
    extraHourNoteEn: String(row.extra_hour_note_en || ''),
    ctaText: String(row.cta_text || ''),
    ctaTextEn: String(row.cta_text_en || ''),
    surchargeNote: String(row.surcharge_note || ''),
    surchargeNoteEn: String(row.surcharge_note_en || ''),
    itinerary: safeJsonParse(row.itinerary_json, []),
    isActive: Number(row.is_active) === 1,
    sortOrder: Number(row.sort_order || 0),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToVehicle(row: Record<string, unknown>): CatalogVehicle {
  return {
    id: String(row.id),
    name: String(row.name),
    imageUrl: String(row.image_url || ''),
    capacity: Number(row.capacity || 5),
    priceUsdPerDay: Number(row.price_usd_per_day || 45),
    priceNote: String(row.price_note || ''),
    transmission: String(row.transmission || 'Automatic'),
    isActive: Number(row.is_active) === 1,
    sortOrder: Number(row.sort_order || 0),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToAddon(row: Record<string, unknown>): CatalogAddon {
  const unit = String(row.pricing_unit || 'per_booking');
  return {
    id: String(row.id),
    name: String(row.name),
    nameEn: String(row.name_en || row.name),
    description: String(row.description || ''),
    priceUsd: Number(row.price_usd || 0),
    pricingUnit: unit === 'per_guest' || unit === 'per_car' ? unit : 'per_booking',
    isActive: Number(row.is_active) === 1,
    sortOrder: Number(row.sort_order || 0),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

function rowToBooking(row: Record<string, unknown>): BookingRecord {
  return {
    orderId: String(row.order_id),
    itemType: row.item_type === 'vehicle' ? 'vehicle' : 'tour',
    itemId: String(row.item_id),
    itemTitle: String(row.item_title),
    tourDate: String(row.tour_date),
    guestName: String(row.guest_name),
    guestEmail: String(row.guest_email || ''),
    guestWhatsapp: String(row.guest_whatsapp),
    guestCount: Number(row.guest_count || 1),
    carsCount: Number(row.cars_count || 1),
    pickupLocation: String(row.pickup_location || ''),
    specialNotes: String(row.special_notes || ''),
    addons: safeJsonParse<BookingAddonSnapshot[]>(row.addons_json, []),
    baseTotalUsd: Number(row.base_total_usd || 0),
    addonsTotalUsd: Number(row.addons_total_usd || 0),
    totalUsd: Number(row.total_usd || 0),
    usdToIdrRate: Number(row.usd_to_idr_rate || 16000),
    totalIdr: Number(row.total_idr || 0),
    paymentType: row.payment_type === 'full' ? 'full' : 'dp',
    dpPercentage: Number(row.dp_percentage || 30),
    amountDueIdr: Number(row.amount_due_idr || 0),
    remainingBalanceIdr: Number(row.remaining_balance_idr || 0),
    paymentStatus: (String(row.payment_status || 'pending') as PaymentStatus),
    bookingStatus: (String(row.booking_status || 'new') as BookingStatus),
    midtransToken: row.midtrans_token ? String(row.midtrans_token) : null,
    midtransRedirectUrl: row.midtrans_redirect_url ? String(row.midtrans_redirect_url) : null,
    midtransTransactionStatus: row.midtrans_transaction_status ? String(row.midtrans_transaction_status) : null,
    midtransPaymentType: row.midtrans_payment_type ? String(row.midtrans_payment_type) : null,
    midtransFraudStatus: row.midtrans_fraud_status ? String(row.midtrans_fraud_status) : null,
    emailSentAt: row.email_sent_at ? String(row.email_sent_at) : null,
    adminNotes: String(row.admin_notes || ''),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

class D1BookingRepository implements BookingRepository {
  readonly mode: DbMode = 'd1';
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  constructor(private readonly db: D1DatabaseLike) {}

  async ensureReady(): Promise<void> {
    if (this.initialized) return;
    if (!this.initPromise) {
      this.initPromise = this.initSchemaAndSeed().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
    this.initialized = true;
  }

  private async initSchemaAndSeed(): Promise<void> {
    const ddlStatements = [
      `CREATE TABLE IF NOT EXISTS admin_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, iterations INTEGER NOT NULL DEFAULT 100000, created_at TEXT NOT NULL)`,
      `CREATE TABLE IF NOT EXISTS admin_sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE)`,
      `CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at)`,
      `CREATE INDEX IF NOT EXISTS idx_admin_sessions_user_id ON admin_sessions(user_id)`,
      `CREATE TABLE IF NOT EXISTS catalog_tours (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, title_en TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', duration TEXT NOT NULL DEFAULT '', duration_en TEXT NOT NULL DEFAULT '', price_usd REAL NOT NULL, price_note TEXT NOT NULL DEFAULT '/ mobil (hingga 10 jam)', price_note_en TEXT NOT NULL DEFAULT '/ car (up to 10 hours)', rating REAL NOT NULL DEFAULT 5.0, reviews_count INTEGER NOT NULL DEFAULT 0, image_url TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', description_en TEXT NOT NULL DEFAULT '', destinations_json TEXT NOT NULL DEFAULT '[]', inclusions_json TEXT NOT NULL DEFAULT '[]', inclusions_en_json TEXT NOT NULL DEFAULT '[]', exclusions_json TEXT NOT NULL DEFAULT '[]', exclusions_en_json TEXT NOT NULL DEFAULT '[]', extra_hour_note TEXT NOT NULL DEFAULT '', extra_hour_note_en TEXT NOT NULL DEFAULT '', cta_text TEXT NOT NULL DEFAULT '', cta_text_en TEXT NOT NULL DEFAULT '', surcharge_note TEXT NOT NULL DEFAULT '', surcharge_note_en TEXT NOT NULL DEFAULT '', itinerary_json TEXT NOT NULL DEFAULT '[]', is_active INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE INDEX IF NOT EXISTS idx_catalog_tours_active_sort ON catalog_tours(is_active, sort_order)`,
      `CREATE TABLE IF NOT EXISTS catalog_vehicles (id TEXT PRIMARY KEY, name TEXT NOT NULL, image_url TEXT NOT NULL DEFAULT '', capacity INTEGER NOT NULL DEFAULT 5, price_usd_per_day REAL NOT NULL DEFAULT 45, price_note TEXT NOT NULL DEFAULT '/ hari (dengan driver)', transmission TEXT NOT NULL DEFAULT 'Automatic', is_active INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE INDEX IF NOT EXISTS idx_catalog_vehicles_active_sort ON catalog_vehicles(is_active, sort_order)`,
      `CREATE TABLE IF NOT EXISTS catalog_addons (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_en TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_usd REAL NOT NULL DEFAULT 0, pricing_unit TEXT NOT NULL DEFAULT 'per_booking', is_active INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE INDEX IF NOT EXISTS idx_catalog_addons_active_sort ON catalog_addons(is_active, sort_order)`,
      `CREATE TABLE IF NOT EXISTS bookings (order_id TEXT PRIMARY KEY, item_type TEXT NOT NULL, item_id TEXT NOT NULL, item_title TEXT NOT NULL, tour_date TEXT NOT NULL, guest_name TEXT NOT NULL, guest_email TEXT NOT NULL DEFAULT '', guest_whatsapp TEXT NOT NULL, guest_count INTEGER NOT NULL DEFAULT 1, cars_count INTEGER NOT NULL DEFAULT 1, pickup_location TEXT NOT NULL DEFAULT '', special_notes TEXT NOT NULL DEFAULT '', addons_json TEXT NOT NULL DEFAULT '[]', base_total_usd REAL NOT NULL, addons_total_usd REAL NOT NULL DEFAULT 0, total_usd REAL NOT NULL, usd_to_idr_rate INTEGER NOT NULL, total_idr INTEGER NOT NULL, payment_type TEXT NOT NULL DEFAULT 'dp', dp_percentage INTEGER NOT NULL DEFAULT 30, amount_due_idr INTEGER NOT NULL, remaining_balance_idr INTEGER NOT NULL, payment_status TEXT NOT NULL DEFAULT 'pending', booking_status TEXT NOT NULL DEFAULT 'new', midtrans_token TEXT, midtrans_redirect_url TEXT, midtrans_transaction_status TEXT, midtrans_payment_type TEXT, midtrans_fraud_status TEXT, email_sent_at TEXT, admin_notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings(created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON bookings(payment_status)`,
      `CREATE INDEX IF NOT EXISTS idx_bookings_booking_status ON bookings(booking_status)`,
      `CREATE INDEX IF NOT EXISTS idx_bookings_item ON bookings(item_type, item_id)`,
      `CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    ];

    for (const stmt of ddlStatements) {
      await this.db.prepare(stmt).run();
    }

    // Idempotent initial seed for tours
    const tourCountRow = await this.db.prepare('SELECT COUNT(*) as cnt FROM catalog_tours').first<{ cnt: number }>();
    if (!tourCountRow || Number(tourCountRow.cnt) === 0) {
      for (const tour of getSeedTours()) {
        await this.createTour(tour);
      }
    }

    // Idempotent initial seed for vehicles
    const vehicleCountRow = await this.db.prepare('SELECT COUNT(*) as cnt FROM catalog_vehicles').first<{ cnt: number }>();
    if (!vehicleCountRow || Number(vehicleCountRow.cnt) === 0) {
      for (const vehicle of getSeedVehicles()) {
        await this.createVehicle(vehicle);
      }
    }

    // Idempotent initial seed for add-ons
    const addonCountRow = await this.db.prepare('SELECT COUNT(*) as cnt FROM catalog_addons').first<{ cnt: number }>();
    if (!addonCountRow || Number(addonCountRow.cnt) === 0) {
      for (const addon of getSeedAddons()) {
        await this.createAddon(addon);
      }
    }

    // Idempotent initial seed for settings
    const defaults = getSeedSettings();
    const pairs: [string, string][] = [
      ['brandName', defaults.brandName],
      ['usdToIdrRate', String(defaults.usdToIdrRate)],
      ['defaultDpPercentage', String(defaults.defaultDpPercentage)],
      ['adminWhatsapp', defaults.adminWhatsapp],
    ];
    for (const [k, v] of pairs) {
      await this.db
        .prepare('INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)')
        .bind(k, v, defaults.updatedAt)
        .run();
    }
  }

  async countAdminUsers(): Promise<number> {
    const row = await this.db.prepare('SELECT COUNT(*) as cnt FROM admin_users').first<{ cnt: number }>();
    return Number(row?.cnt || 0);
  }

  async findAdminByEmail(email: string): Promise<AdminUserRow | null> {
    const row = await this.db
      .prepare('SELECT * FROM admin_users WHERE lower(email) = lower(?) LIMIT 1')
      .bind(email)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      passwordHash: String(row.password_hash),
      passwordSalt: String(row.password_salt),
      iterations: Number(row.iterations || 100000),
      createdAt: String(row.created_at),
    };
  }

  async createAdminUser(user: AdminUserRow): Promise<void> {
    await this.db
      .prepare(
        'INSERT INTO admin_users (id, email, name, password_hash, password_salt, iterations, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(user.id, user.email, user.name, user.passwordHash, user.passwordSalt, user.iterations, user.createdAt)
      .run();
  }

  async createSession(session: AdminSessionRecord): Promise<void> {
    // Opportunistically clean expired sessions
    await this.db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').bind(new Date().toISOString()).run();
    await this.db
      .prepare(
        'INSERT INTO admin_sessions (token_hash, user_id, email, name, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(session.tokenHash, session.userId, session.email, session.name, session.expiresAt, session.createdAt)
      .run();
  }

  async findSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM admin_sessions WHERE token_hash = ? LIMIT 1')
      .bind(tokenHash)
      .first<Record<string, unknown>>();
    if (!row) return null;
    const expiresAt = String(row.expires_at);
    if (Date.parse(expiresAt) <= Date.now()) {
      await this.deleteSessionByTokenHash(tokenHash);
      return null;
    }
    return {
      tokenHash: String(row.token_hash),
      userId: String(row.user_id),
      email: String(row.email),
      name: String(row.name),
      expiresAt,
      createdAt: String(row.created_at),
    };
  }

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    await this.db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run();
  }

  async getSettings(): Promise<AppSettings> {
    const defaults = getSeedSettings();
    const res = await this.db.prepare('SELECT key, value, updated_at FROM app_settings').all<Record<string, unknown>>();
    const map = new Map<string, string>();
    let latestUpdated = defaults.updatedAt;
    for (const r of res.results || []) {
      map.set(String(r.key), String(r.value));
      const u = String(r.updated_at || '');
      if (u > latestUpdated) latestUpdated = u;
    }
    return {
      brandName: map.get('brandName') || defaults.brandName,
      usdToIdrRate: Math.max(1000, Number(map.get('usdToIdrRate') || defaults.usdToIdrRate)),
      defaultDpPercentage: Math.min(100, Math.max(1, Number(map.get('defaultDpPercentage') || defaults.defaultDpPercentage))),
      adminWhatsapp: map.get('adminWhatsapp') || defaults.adminWhatsapp,
      updatedAt: latestUpdated,
    };
  }

  async updateSettings(
    patch: Partial<Pick<AppSettings, 'brandName' | 'usdToIdrRate' | 'defaultDpPercentage' | 'adminWhatsapp'>>
  ): Promise<AppSettings> {
    const now = new Date().toISOString();
    const entries: [string, string][] = [];
    if (patch.brandName !== undefined) entries.push(['brandName', patch.brandName]);
    if (patch.usdToIdrRate !== undefined) entries.push(['usdToIdrRate', String(patch.usdToIdrRate)]);
    if (patch.defaultDpPercentage !== undefined) entries.push(['defaultDpPercentage', String(patch.defaultDpPercentage)]);
    if (patch.adminWhatsapp !== undefined) entries.push(['adminWhatsapp', patch.adminWhatsapp]);

    for (const [k, v] of entries) {
      await this.db
        .prepare(
          'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
        )
        .bind(k, v, now)
        .run();
    }
    return this.getSettings();
  }

  async listTours(activeOnly: boolean): Promise<CatalogTour[]> {
    const sql = activeOnly
      ? 'SELECT * FROM catalog_tours WHERE is_active = 1 ORDER BY sort_order ASC, title ASC'
      : 'SELECT * FROM catalog_tours ORDER BY sort_order ASC, title ASC';
    const res = await this.db.prepare(sql).all<Record<string, unknown>>();
    return (res.results || []).map(rowToTour);
  }

  async getTourById(id: string): Promise<CatalogTour | null> {
    const row = await this.db
      .prepare('SELECT * FROM catalog_tours WHERE id = ? OR slug = ? LIMIT 1')
      .bind(id, id)
      .first<Record<string, unknown>>();
    return row ? rowToTour(row) : null;
  }

  async createTour(tour: CatalogTour): Promise<CatalogTour> {
    await this.db
      .prepare(
        `INSERT INTO catalog_tours (
          id, slug, title, title_en, tag, duration, duration_en, price_usd, price_note, price_note_en,
          rating, reviews_count, image_url, description, description_en, destinations_json,
          inclusions_json, inclusions_en_json, exclusions_json, exclusions_en_json,
          extra_hour_note, extra_hour_note_en, cta_text, cta_text_en, surcharge_note, surcharge_note_en,
          itinerary_json, is_active, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        tour.id,
        tour.slug,
        tour.title,
        tour.titleEn,
        tour.tag,
        tour.duration,
        tour.durationEn,
        tour.priceUsd,
        tour.priceNote,
        tour.priceNoteEn,
        tour.rating,
        tour.reviewsCount,
        tour.imageUrl,
        tour.description,
        tour.descriptionEn,
        JSON.stringify(tour.destinations),
        JSON.stringify(tour.inclusions),
        JSON.stringify(tour.inclusionsEn),
        JSON.stringify(tour.exclusions),
        JSON.stringify(tour.exclusionsEn),
        tour.extraHourNote,
        tour.extraHourNoteEn,
        tour.ctaText,
        tour.ctaTextEn,
        tour.surchargeNote,
        tour.surchargeNoteEn,
        JSON.stringify(tour.itinerary),
        tour.isActive ? 1 : 0,
        tour.sortOrder,
        tour.createdAt,
        tour.updatedAt
      )
      .run();
    return tour;
  }

  async updateTour(id: string, patch: Partial<CatalogTour>): Promise<CatalogTour | null> {
    const existing = await this.getTourById(id);
    if (!existing) return null;
    const updated: CatalogTour = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    await this.db
      .prepare(
        `UPDATE catalog_tours SET
          slug = ?, title = ?, title_en = ?, tag = ?, duration = ?, duration_en = ?,
          price_usd = ?, price_note = ?, price_note_en = ?, rating = ?, reviews_count = ?,
          image_url = ?, description = ?, description_en = ?, destinations_json = ?,
          inclusions_json = ?, inclusions_en_json = ?, exclusions_json = ?, exclusions_en_json = ?,
          extra_hour_note = ?, extra_hour_note_en = ?, cta_text = ?, cta_text_en = ?,
          surcharge_note = ?, surcharge_note_en = ?, itinerary_json = ?,
          is_active = ?, sort_order = ?, updated_at = ?
        WHERE id = ?`
      )
      .bind(
        updated.slug,
        updated.title,
        updated.titleEn,
        updated.tag,
        updated.duration,
        updated.durationEn,
        updated.priceUsd,
        updated.priceNote,
        updated.priceNoteEn,
        updated.rating,
        updated.reviewsCount,
        updated.imageUrl,
        updated.description,
        updated.descriptionEn,
        JSON.stringify(updated.destinations),
        JSON.stringify(updated.inclusions),
        JSON.stringify(updated.inclusionsEn),
        JSON.stringify(updated.exclusions),
        JSON.stringify(updated.exclusionsEn),
        updated.extraHourNote,
        updated.extraHourNoteEn,
        updated.ctaText,
        updated.ctaTextEn,
        updated.surchargeNote,
        updated.surchargeNoteEn,
        JSON.stringify(updated.itinerary),
        updated.isActive ? 1 : 0,
        updated.sortOrder,
        updated.updatedAt,
        existing.id
      )
      .run();
    return updated;
  }

  async deleteTour(id: string): Promise<DeleteResult> {
    const existing = await this.getTourById(id);
    if (!existing) return { deleted: false, softDisabled: false, reason: 'not_found' };
    const ref = await this.db
      .prepare('SELECT COUNT(*) as cnt FROM bookings WHERE item_type = ? AND item_id = ?')
      .bind('tour', existing.id)
      .first<{ cnt: number }>();
    if (ref && Number(ref.cnt) > 0) {
      await this.db
        .prepare('UPDATE catalog_tours SET is_active = 0, updated_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), existing.id)
        .run();
      return {
        deleted: false,
        softDisabled: true,
        reason: 'Item memiliki riwayat booking sehingga dinonaktifkan (soft-disable).',
      };
    }
    await this.db.prepare('DELETE FROM catalog_tours WHERE id = ?').bind(existing.id).run();
    return { deleted: true, softDisabled: false };
  }

  async listVehicles(activeOnly: boolean): Promise<CatalogVehicle[]> {
    const sql = activeOnly
      ? 'SELECT * FROM catalog_vehicles WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
      : 'SELECT * FROM catalog_vehicles ORDER BY sort_order ASC, name ASC';
    const res = await this.db.prepare(sql).all<Record<string, unknown>>();
    return (res.results || []).map(rowToVehicle);
  }

  async getVehicleById(id: string): Promise<CatalogVehicle | null> {
    const row = await this.db
      .prepare('SELECT * FROM catalog_vehicles WHERE id = ? LIMIT 1')
      .bind(id)
      .first<Record<string, unknown>>();
    return row ? rowToVehicle(row) : null;
  }

  async createVehicle(vehicle: CatalogVehicle): Promise<CatalogVehicle> {
    await this.db
      .prepare(
        `INSERT INTO catalog_vehicles (
          id, name, image_url, capacity, price_usd_per_day, price_note, transmission, is_active, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        vehicle.id,
        vehicle.name,
        vehicle.imageUrl,
        vehicle.capacity,
        vehicle.priceUsdPerDay,
        vehicle.priceNote,
        vehicle.transmission,
        vehicle.isActive ? 1 : 0,
        vehicle.sortOrder,
        vehicle.createdAt,
        vehicle.updatedAt
      )
      .run();
    return vehicle;
  }

  async updateVehicle(id: string, patch: Partial<CatalogVehicle>): Promise<CatalogVehicle | null> {
    const existing = await this.getVehicleById(id);
    if (!existing) return null;
    const updated: CatalogVehicle = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    await this.db
      .prepare(
        `UPDATE catalog_vehicles SET
          name = ?, image_url = ?, capacity = ?, price_usd_per_day = ?, price_note = ?,
          transmission = ?, is_active = ?, sort_order = ?, updated_at = ?
        WHERE id = ?`
      )
      .bind(
        updated.name,
        updated.imageUrl,
        updated.capacity,
        updated.priceUsdPerDay,
        updated.priceNote,
        updated.transmission,
        updated.isActive ? 1 : 0,
        updated.sortOrder,
        updated.updatedAt,
        existing.id
      )
      .run();
    return updated;
  }

  async deleteVehicle(id: string): Promise<DeleteResult> {
    const existing = await this.getVehicleById(id);
    if (!existing) return { deleted: false, softDisabled: false, reason: 'not_found' };
    const ref = await this.db
      .prepare('SELECT COUNT(*) as cnt FROM bookings WHERE item_type = ? AND item_id = ?')
      .bind('vehicle', existing.id)
      .first<{ cnt: number }>();
    if (ref && Number(ref.cnt) > 0) {
      await this.db
        .prepare('UPDATE catalog_vehicles SET is_active = 0, updated_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), existing.id)
        .run();
      return {
        deleted: false,
        softDisabled: true,
        reason: 'Kendaraan memiliki riwayat booking sehingga dinonaktifkan (soft-disable).',
      };
    }
    await this.db.prepare('DELETE FROM catalog_vehicles WHERE id = ?').bind(existing.id).run();
    return { deleted: true, softDisabled: false };
  }

  async listAddons(activeOnly: boolean): Promise<CatalogAddon[]> {
    const sql = activeOnly
      ? 'SELECT * FROM catalog_addons WHERE is_active = 1 ORDER BY sort_order ASC, name ASC'
      : 'SELECT * FROM catalog_addons ORDER BY sort_order ASC, name ASC';
    const res = await this.db.prepare(sql).all<Record<string, unknown>>();
    return (res.results || []).map(rowToAddon);
  }

  async getAddonById(id: string): Promise<CatalogAddon | null> {
    const row = await this.db
      .prepare('SELECT * FROM catalog_addons WHERE id = ? LIMIT 1')
      .bind(id)
      .first<Record<string, unknown>>();
    return row ? rowToAddon(row) : null;
  }

  async createAddon(addon: CatalogAddon): Promise<CatalogAddon> {
    await this.db
      .prepare(
        `INSERT INTO catalog_addons (
          id, name, name_en, description, price_usd, pricing_unit, is_active, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        addon.id,
        addon.name,
        addon.nameEn,
        addon.description,
        addon.priceUsd,
        addon.pricingUnit,
        addon.isActive ? 1 : 0,
        addon.sortOrder,
        addon.createdAt,
        addon.updatedAt
      )
      .run();
    return addon;
  }

  async updateAddon(id: string, patch: Partial<CatalogAddon>): Promise<CatalogAddon | null> {
    const existing = await this.getAddonById(id);
    if (!existing) return null;
    const updated: CatalogAddon = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    await this.db
      .prepare(
        `UPDATE catalog_addons SET
          name = ?, name_en = ?, description = ?, price_usd = ?, pricing_unit = ?,
          is_active = ?, sort_order = ?, updated_at = ?
        WHERE id = ?`
      )
      .bind(
        updated.name,
        updated.nameEn,
        updated.description,
        updated.priceUsd,
        updated.pricingUnit,
        updated.isActive ? 1 : 0,
        updated.sortOrder,
        updated.updatedAt,
        existing.id
      )
      .run();
    return updated;
  }

  async deleteAddon(id: string): Promise<DeleteResult> {
    const existing = await this.getAddonById(id);
    if (!existing) return { deleted: false, softDisabled: false, reason: 'not_found' };
    const allBookings = await this.db
      .prepare('SELECT addons_json FROM bookings')
      .all<Record<string, unknown>>();
    const used = (allBookings.results || []).some((row) =>
      safeJsonParse<BookingAddonSnapshot[]>(row.addons_json, []).some((a) => a.id === existing.id)
    );
    if (used) {
      await this.db
        .prepare('UPDATE catalog_addons SET is_active = 0, updated_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), existing.id)
        .run();
      return {
        deleted: false,
        softDisabled: true,
        reason: 'Add-on memiliki riwayat booking sehingga dinonaktifkan (soft-disable).',
      };
    }
    await this.db.prepare('DELETE FROM catalog_addons WHERE id = ?').bind(existing.id).run();
    return { deleted: true, softDisabled: false };
  }

  async createBooking(booking: BookingRecord): Promise<BookingRecord> {
    await this.db
      .prepare(
        `INSERT INTO bookings (
          order_id, item_type, item_id, item_title, tour_date, guest_name, guest_email, guest_whatsapp,
          guest_count, cars_count, pickup_location, special_notes, addons_json, base_total_usd,
          addons_total_usd, total_usd, usd_to_idr_rate, total_idr, payment_type, dp_percentage,
          amount_due_idr, remaining_balance_idr, payment_status, booking_status, midtrans_token,
          midtrans_redirect_url, midtrans_transaction_status, midtrans_payment_type, midtrans_fraud_status,
          email_sent_at, admin_notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        booking.orderId,
        booking.itemType,
        booking.itemId,
        booking.itemTitle,
        booking.tourDate,
        booking.guestName,
        booking.guestEmail,
        booking.guestWhatsapp,
        booking.guestCount,
        booking.carsCount,
        booking.pickupLocation,
        booking.specialNotes,
        JSON.stringify(booking.addons),
        booking.baseTotalUsd,
        booking.addonsTotalUsd,
        booking.totalUsd,
        booking.usdToIdrRate,
        booking.totalIdr,
        booking.paymentType,
        booking.dpPercentage,
        booking.amountDueIdr,
        booking.remainingBalanceIdr,
        booking.paymentStatus,
        booking.bookingStatus,
        booking.midtransToken,
        booking.midtransRedirectUrl,
        booking.midtransTransactionStatus,
        booking.midtransPaymentType,
        booking.midtransFraudStatus,
        booking.emailSentAt,
        booking.adminNotes,
        booking.createdAt,
        booking.updatedAt
      )
      .run();
    return booking;
  }

  async getBookingByOrderId(orderId: string): Promise<BookingRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM bookings WHERE order_id = ? LIMIT 1')
      .bind(orderId)
      .first<Record<string, unknown>>();
    return row ? rowToBooking(row) : null;
  }

  async listBookings(filters?: {
    search?: string;
    paymentStatus?: string;
    bookingStatus?: string;
  }): Promise<{ bookings: BookingRecord[]; summary: BookingSummaryMetrics }> {
    const allRes = await this.db
      .prepare('SELECT * FROM bookings ORDER BY created_at DESC')
      .all<Record<string, unknown>>();
    const all = (allRes.results || []).map(rowToBooking);
    const summary = computeSummary(all);

    const search = (filters?.search || '').trim().toLowerCase();
    const pStatus = (filters?.paymentStatus || '').trim().toLowerCase();
    const bStatus = (filters?.bookingStatus || '').trim().toLowerCase();

    const filtered = all.filter((b) => {
      if (pStatus && pStatus !== 'all' && b.paymentStatus !== pStatus) return false;
      if (bStatus && bStatus !== 'all' && b.bookingStatus !== bStatus) return false;
      if (search) {
        const hay = `${b.orderId} ${b.guestName} ${b.guestEmail} ${b.guestWhatsapp} ${b.itemTitle} ${b.pickupLocation}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return { bookings: filtered, summary };
  }

  async updateBooking(
    orderId: string,
    patch: Partial<
      Pick<
        BookingRecord,
        | 'paymentStatus'
        | 'bookingStatus'
        | 'midtransToken'
        | 'midtransRedirectUrl'
        | 'midtransTransactionStatus'
        | 'midtransPaymentType'
        | 'midtransFraudStatus'
        | 'emailSentAt'
        | 'adminNotes'
      >
    >
  ): Promise<BookingRecord | null> {
    const existing = await this.getBookingByOrderId(orderId);
    if (!existing) return null;
    const updated: BookingRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await this.db
      .prepare(
        `UPDATE bookings SET
          payment_status = ?, booking_status = ?, midtrans_token = ?, midtrans_redirect_url = ?,
          midtrans_transaction_status = ?, midtrans_payment_type = ?, midtrans_fraud_status = ?,
          email_sent_at = ?, admin_notes = ?, updated_at = ?
        WHERE order_id = ?`
      )
      .bind(
        updated.paymentStatus,
        updated.bookingStatus,
        updated.midtransToken,
        updated.midtransRedirectUrl,
        updated.midtransTransactionStatus,
        updated.midtransPaymentType,
        updated.midtransFraudStatus,
        updated.emailSentAt,
        updated.adminNotes,
        updated.updatedAt,
        orderId
      )
      .run();
    return updated;
  }

  async markEmailSentIfUnset(orderId: string, timestamp: string): Promise<boolean> {
    const res = await this.db
      .prepare('UPDATE bookings SET email_sent_at = ?, updated_at = ? WHERE order_id = ? AND email_sent_at IS NULL')
      .bind(timestamp, timestamp, orderId)
      .run();
    return Number(res.meta?.changes || 0) > 0;
  }
}

interface MemoryState {
  adminUsers: Map<string, AdminUserRow>;
  sessions: Map<string, AdminSessionRecord>;
  tours: Map<string, CatalogTour>;
  vehicles: Map<string, CatalogVehicle>;
  addons: Map<string, CatalogAddon>;
  bookings: Map<string, BookingRecord>;
  settings: AppSettings;
}

const memoryState: MemoryState = {
  adminUsers: new Map(),
  sessions: new Map(),
  tours: new Map(getSeedTours().map((t) => [t.id, t])),
  vehicles: new Map(getSeedVehicles().map((v) => [v.id, v])),
  addons: new Map(getSeedAddons().map((a) => [a.id, a])),
  bookings: new Map(),
  settings: getSeedSettings(),
};

class InMemoryBookingRepository implements BookingRepository {
  readonly mode: DbMode = 'memory';

  async ensureReady(): Promise<void> {}

  async countAdminUsers(): Promise<number> {
    return memoryState.adminUsers.size;
  }

  async findAdminByEmail(email: string): Promise<AdminUserRow | null> {
    const target = email.toLowerCase();
    for (const user of memoryState.adminUsers.values()) {
      if (user.email.toLowerCase() === target) return { ...user };
    }
    return null;
  }

  async createAdminUser(user: AdminUserRow): Promise<void> {
    memoryState.adminUsers.set(user.id, { ...user });
  }

  async createSession(session: AdminSessionRecord): Promise<void> {
    const now = Date.now();
    for (const [k, s] of memoryState.sessions.entries()) {
      if (Date.parse(s.expiresAt) <= now) memoryState.sessions.delete(k);
    }
    memoryState.sessions.set(session.tokenHash, { ...session });
  }

  async findSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null> {
    const session = memoryState.sessions.get(tokenHash);
    if (!session) return null;
    if (Date.parse(session.expiresAt) <= Date.now()) {
      memoryState.sessions.delete(tokenHash);
      return null;
    }
    return { ...session };
  }

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    memoryState.sessions.delete(tokenHash);
  }

  async getSettings(): Promise<AppSettings> {
    return { ...memoryState.settings };
  }

  async updateSettings(
    patch: Partial<Pick<AppSettings, 'brandName' | 'usdToIdrRate' | 'defaultDpPercentage' | 'adminWhatsapp'>>
  ): Promise<AppSettings> {
    memoryState.settings = {
      ...memoryState.settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    return { ...memoryState.settings };
  }

  async listTours(activeOnly: boolean): Promise<CatalogTour[]> {
    return Array.from(memoryState.tours.values())
      .filter((t) => (!activeOnly || t.isActive))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title))
      .map((t) => ({ ...t }));
  }

  async getTourById(id: string): Promise<CatalogTour | null> {
    const direct = memoryState.tours.get(id);
    if (direct) return { ...direct };
    for (const t of memoryState.tours.values()) {
      if (t.slug === id) return { ...t };
    }
    return null;
  }

  async createTour(tour: CatalogTour): Promise<CatalogTour> {
    memoryState.tours.set(tour.id, { ...tour });
    return { ...tour };
  }

  async updateTour(id: string, patch: Partial<CatalogTour>): Promise<CatalogTour | null> {
    const existing = await this.getTourById(id);
    if (!existing) return null;
    const updated: CatalogTour = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    memoryState.tours.set(existing.id, updated);
    return { ...updated };
  }

  async deleteTour(id: string): Promise<DeleteResult> {
    const existing = await this.getTourById(id);
    if (!existing) return { deleted: false, softDisabled: false, reason: 'not_found' };
    const used = Array.from(memoryState.bookings.values()).some(
      (b) => b.itemType === 'tour' && b.itemId === existing.id
    );
    if (used) {
      await this.updateTour(existing.id, { isActive: false });
      return {
        deleted: false,
        softDisabled: true,
        reason: 'Item memiliki riwayat booking sehingga dinonaktifkan (soft-disable).',
      };
    }
    memoryState.tours.delete(existing.id);
    return { deleted: true, softDisabled: false };
  }

  async listVehicles(activeOnly: boolean): Promise<CatalogVehicle[]> {
    return Array.from(memoryState.vehicles.values())
      .filter((v) => (!activeOnly || v.isActive))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((v) => ({ ...v }));
  }

  async getVehicleById(id: string): Promise<CatalogVehicle | null> {
    const v = memoryState.vehicles.get(id);
    return v ? { ...v } : null;
  }

  async createVehicle(vehicle: CatalogVehicle): Promise<CatalogVehicle> {
    memoryState.vehicles.set(vehicle.id, { ...vehicle });
    return { ...vehicle };
  }

  async updateVehicle(id: string, patch: Partial<CatalogVehicle>): Promise<CatalogVehicle | null> {
    const existing = await this.getVehicleById(id);
    if (!existing) return null;
    const updated: CatalogVehicle = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    memoryState.vehicles.set(existing.id, updated);
    return { ...updated };
  }

  async deleteVehicle(id: string): Promise<DeleteResult> {
    const existing = await this.getVehicleById(id);
    if (!existing) return { deleted: false, softDisabled: false, reason: 'not_found' };
    const used = Array.from(memoryState.bookings.values()).some(
      (b) => b.itemType === 'vehicle' && b.itemId === existing.id
    );
    if (used) {
      await this.updateVehicle(existing.id, { isActive: false });
      return {
        deleted: false,
        softDisabled: true,
        reason: 'Kendaraan memiliki riwayat booking sehingga dinonaktifkan (soft-disable).',
      };
    }
    memoryState.vehicles.delete(existing.id);
    return { deleted: true, softDisabled: false };
  }

  async listAddons(activeOnly: boolean): Promise<CatalogAddon[]> {
    return Array.from(memoryState.addons.values())
      .filter((a) => (!activeOnly || a.isActive))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((a) => ({ ...a }));
  }

  async getAddonById(id: string): Promise<CatalogAddon | null> {
    const a = memoryState.addons.get(id);
    return a ? { ...a } : null;
  }

  async createAddon(addon: CatalogAddon): Promise<CatalogAddon> {
    memoryState.addons.set(addon.id, { ...addon });
    return { ...addon };
  }

  async updateAddon(id: string, patch: Partial<CatalogAddon>): Promise<CatalogAddon | null> {
    const existing = await this.getAddonById(id);
    if (!existing) return null;
    const updated: CatalogAddon = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    memoryState.addons.set(existing.id, updated);
    return { ...updated };
  }

  async deleteAddon(id: string): Promise<DeleteResult> {
    const existing = await this.getAddonById(id);
    if (!existing) return { deleted: false, softDisabled: false, reason: 'not_found' };
    const used = Array.from(memoryState.bookings.values()).some((b) =>
      b.addons.some((a) => a.id === existing.id)
    );
    if (used) {
      await this.updateAddon(existing.id, { isActive: false });
      return {
        deleted: false,
        softDisabled: true,
        reason: 'Add-on memiliki riwayat booking sehingga dinonaktifkan (soft-disable).',
      };
    }
    memoryState.addons.delete(existing.id);
    return { deleted: true, softDisabled: false };
  }

  async createBooking(booking: BookingRecord): Promise<BookingRecord> {
    memoryState.bookings.set(booking.orderId, { ...booking });
    return { ...booking };
  }

  async getBookingByOrderId(orderId: string): Promise<BookingRecord | null> {
    const b = memoryState.bookings.get(orderId);
    return b ? { ...b } : null;
  }

  async listBookings(filters?: {
    search?: string;
    paymentStatus?: string;
    bookingStatus?: string;
  }): Promise<{ bookings: BookingRecord[]; summary: BookingSummaryMetrics }> {
    const all = Array.from(memoryState.bookings.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    const summary = computeSummary(all);

    const search = (filters?.search || '').trim().toLowerCase();
    const pStatus = (filters?.paymentStatus || '').trim().toLowerCase();
    const bStatus = (filters?.bookingStatus || '').trim().toLowerCase();

    const filtered = all
      .filter((b) => {
        if (pStatus && pStatus !== 'all' && b.paymentStatus !== pStatus) return false;
        if (bStatus && bStatus !== 'all' && b.bookingStatus !== bStatus) return false;
        if (search) {
          const hay = `${b.orderId} ${b.guestName} ${b.guestEmail} ${b.guestWhatsapp} ${b.itemTitle} ${b.pickupLocation}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((b) => ({ ...b }));

    return { bookings: filtered, summary };
  }

  async updateBooking(
    orderId: string,
    patch: Partial<
      Pick<
        BookingRecord,
        | 'paymentStatus'
        | 'bookingStatus'
        | 'midtransToken'
        | 'midtransRedirectUrl'
        | 'midtransTransactionStatus'
        | 'midtransPaymentType'
        | 'midtransFraudStatus'
        | 'emailSentAt'
        | 'adminNotes'
      >
    >
  ): Promise<BookingRecord | null> {
    const existing = memoryState.bookings.get(orderId);
    if (!existing) return null;
    const updated: BookingRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    memoryState.bookings.set(orderId, updated);
    return { ...updated };
  }

  async markEmailSentIfUnset(orderId: string, timestamp: string): Promise<boolean> {
    const existing = memoryState.bookings.get(orderId);
    if (!existing || existing.emailSentAt) return false;
    existing.emailSentAt = timestamp;
    existing.updatedAt = timestamp;
    return true;
  }
}

const d1RepoCache = new WeakMap<D1DatabaseLike, D1BookingRepository>();
const memoryRepoSingleton = new InMemoryBookingRepository();

export function getRepository(env: RuntimeEnv): BookingRepository {
  if (env.BOOKING_DB && typeof env.BOOKING_DB.prepare === 'function') {
    let repo = d1RepoCache.get(env.BOOKING_DB);
    if (!repo) {
      repo = new D1BookingRepository(env.BOOKING_DB);
      d1RepoCache.set(env.BOOKING_DB, repo);
    }
    return repo;
  }
  return memoryRepoSingleton;
}
