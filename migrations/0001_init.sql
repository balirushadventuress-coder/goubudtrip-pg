-- Cloudflare D1 migration schema for Ubudtrip booking & admin system

CREATE TABLE IF NOT EXISTS admin_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  iterations INTEGER NOT NULL DEFAULT 100000,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES admin_users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_user_id ON admin_sessions(user_id);

CREATE TABLE IF NOT EXISTS catalog_tours (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_en TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  duration TEXT NOT NULL DEFAULT '',
  duration_en TEXT NOT NULL DEFAULT '',
  price_usd REAL NOT NULL,
  price_note TEXT NOT NULL DEFAULT '/ mobil (hingga 10 jam)',
  price_note_en TEXT NOT NULL DEFAULT '/ car (up to 10 hours)',
  rating REAL NOT NULL DEFAULT 5.0,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  image_url TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  destinations_json TEXT NOT NULL DEFAULT '[]',
  inclusions_json TEXT NOT NULL DEFAULT '[]',
  inclusions_en_json TEXT NOT NULL DEFAULT '[]',
  exclusions_json TEXT NOT NULL DEFAULT '[]',
  exclusions_en_json TEXT NOT NULL DEFAULT '[]',
  extra_hour_note TEXT NOT NULL DEFAULT '',
  extra_hour_note_en TEXT NOT NULL DEFAULT '',
  cta_text TEXT NOT NULL DEFAULT '',
  cta_text_en TEXT NOT NULL DEFAULT '',
  surcharge_note TEXT NOT NULL DEFAULT '',
  surcharge_note_en TEXT NOT NULL DEFAULT '',
  itinerary_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_tours_active_sort ON catalog_tours(is_active, sort_order);

CREATE TABLE IF NOT EXISTS catalog_vehicles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 5,
  price_usd_per_day REAL NOT NULL DEFAULT 45,
  price_note TEXT NOT NULL DEFAULT '/ hari (dengan driver)',
  transmission TEXT NOT NULL DEFAULT 'Automatic',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_vehicles_active_sort ON catalog_vehicles(is_active, sort_order);

CREATE TABLE IF NOT EXISTS catalog_addons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_usd REAL NOT NULL DEFAULT 0,
  pricing_unit TEXT NOT NULL DEFAULT 'per_booking',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_catalog_addons_active_sort ON catalog_addons(is_active, sort_order);

CREATE TABLE IF NOT EXISTS bookings (
  order_id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_title TEXT NOT NULL,
  tour_date TEXT NOT NULL,
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL DEFAULT '',
  guest_whatsapp TEXT NOT NULL,
  guest_count INTEGER NOT NULL DEFAULT 1,
  cars_count INTEGER NOT NULL DEFAULT 1,
  pickup_location TEXT NOT NULL DEFAULT '',
  special_notes TEXT NOT NULL DEFAULT '',
  addons_json TEXT NOT NULL DEFAULT '[]',
  base_total_usd REAL NOT NULL,
  addons_total_usd REAL NOT NULL DEFAULT 0,
  total_usd REAL NOT NULL,
  usd_to_idr_rate INTEGER NOT NULL,
  total_idr INTEGER NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'dp',
  dp_percentage INTEGER NOT NULL DEFAULT 30,
  amount_due_idr INTEGER NOT NULL,
  remaining_balance_idr INTEGER NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  booking_status TEXT NOT NULL DEFAULT 'new',
  midtrans_token TEXT,
  midtrans_redirect_url TEXT,
  midtrans_transaction_status TEXT,
  midtrans_payment_type TEXT,
  midtrans_fraud_status TEXT,
  email_sent_at TEXT,
  admin_notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings(created_at);
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON bookings(payment_status);
CREATE INDEX IF NOT EXISTS idx_bookings_booking_status ON bookings(booking_status);
CREATE INDEX IF NOT EXISTS idx_bookings_item ON bookings(item_type, item_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
