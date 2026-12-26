import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutList,
  Map as MapIcon,
  Car,
  PlusSquare,
  Settings,
  LogOut,
  Search,
  RefreshCw,
  MessageCircle,
  X,
  ArrowLeft,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { SITE_CONFIG, sanitizeWhatsappNumber } from '../shared/siteConfig';
import {
  AdminAuthStatusResponse,
  AppSettings,
  BookingRecord,
  BookingStatus,
  BookingSummaryMetrics,
  CatalogAddon,
  CatalogTour,
  CatalogVehicle,
  DbMode,
  PaymentStatus,
} from '../shared/types';
import { useCatalog } from '../context/CatalogContext';
import { AddonsTab, ToursTab, VehiclesTab } from '../components/admin/AdminCatalogTabs';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab';

type AdminTab = 'bookings' | 'tours' | 'vehicles' | 'addons' | 'settings';

const ACCENT = SITE_CONFIG.adminAccentColor;

function formatIdr(n: number): string {
  return `Rp ${Math.round(n || 0).toLocaleString('id-ID')}`;
}

function paymentStatusStyle(status: PaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'text-emerald-700 font-semibold';
    case 'pending':
      return 'text-amber-700 font-medium';
    case 'failed':
    case 'expired':
      return 'text-rose-700 font-medium';
    case 'refunded':
      return 'text-slate-600 font-medium';
    default:
      return 'text-slate-600';
  }
}

export const AdminPage: React.FC = () => {
  const { refreshCatalog } = useCatalog();

  // In-memory session token ONLY (never stored in localStorage / sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatusResponse | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // Auth form fields
  const [email, setEmail] = useState('');
  const [name, setName] = useState('Admin');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Workspace state
  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [dbMode, setDbMode] = useState<DbMode>('memory');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [summary, setSummary] = useState<BookingSummaryMetrics>({
    totalBookings: 0,
    paidBookings: 0,
    pendingBookings: 0,
    totalPaidRevenueIdr: 0,
  });
  const [tours, setTours] = useState<CatalogTour[]>([]);
  const [vehicles, setVehicles] = useState<CatalogVehicle[]>([]);
  const [addons, setAddons] = useState<CatalogAddon[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    brandName: SITE_CONFIG.brandName,
    usdToIdrRate: SITE_CONFIG.defaultUsdToIdrRate,
    defaultDpPercentage: SITE_CONFIG.defaultDpPercentage,
    adminWhatsapp: SITE_CONFIG.operationalWhatsapp,
    updatedAt: '',
  });
  const [integrations, setIntegrations] = useState({
    midtransConfigured: false,
    midtransProduction: false,
    resendConfigured: false,
    envAdminPasswordActive: false,
  });

  // Bookings filter state
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [drawerNotes, setDrawerNotes] = useState('');
  const [drawerMessage, setDrawerMessage] = useState('');
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const apiFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers, cache: 'no-store' });
      if (res.status === 401 && url !== '/api/admin/auth/login') {
        setToken(null);
      }
      return res;
    },
    [token]
  );

  const loadAuthStatus = useCallback(async () => {
    setLoadingAuth(true);
    try {
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch('/api/admin/auth/status', { headers, cache: 'no-store' });
      const data = (await res.json()) as AdminAuthStatusResponse;
      setAuthStatus(data);
      setDbMode(data.dbMode);
    } catch {
      setAuthError('Gagal terhubung ke server API.');
    } finally {
      setLoadingAuth(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  const loadBookings = useCallback(async () => {
    if (!token) return;
    const qs = new URLSearchParams({
      search,
      paymentStatus: paymentFilter,
      bookingStatus: bookingFilter,
    });
    const res = await apiFetch(`/api/admin/bookings?${qs.toString()}`);
    if (!res.ok) return;
    const data = (await res.json()) as {
      bookings: BookingRecord[];
      summary: BookingSummaryMetrics;
      dbMode: DbMode;
    };
    setBookings(data.bookings || []);
    setSummary(data.summary);
    setDbMode(data.dbMode);
  }, [token, apiFetch, search, paymentFilter, bookingFilter]);

  const loadAllAdminData = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const [toursRes, vehiclesRes, addonsRes, settingsRes] = await Promise.all([
        apiFetch('/api/admin/tours'),
        apiFetch('/api/admin/vehicles'),
        apiFetch('/api/admin/addons'),
        apiFetch('/api/admin/settings'),
      ]);
      if (toursRes.ok) {
        const d = (await toursRes.json()) as { tours: CatalogTour[] };
        setTours(d.tours || []);
      }
      if (vehiclesRes.ok) {
        const d = (await vehiclesRes.json()) as { vehicles: CatalogVehicle[] };
        setVehicles(d.vehicles || []);
      }
      if (addonsRes.ok) {
        const d = (await addonsRes.json()) as { addons: CatalogAddon[] };
        setAddons(d.addons || []);
      }
      if (settingsRes.ok) {
        const d = (await settingsRes.json()) as {
          settings: AppSettings;
          dbMode: DbMode;
          integrations: typeof integrations;
        };
        setSettings(d.settings);
        setDbMode(d.dbMode);
        setIntegrations(d.integrations);
      }
      await loadBookings();
    } finally {
      setLoadingData(false);
    }
  }, [token, apiFetch, loadBookings]);

  useEffect(() => {
    if (token) {
      void loadAllAdminData();
    }
  }, [token, loadAllAdminData]);

  useEffect(() => {
    if (token && activeTab === 'bookings') {
      void loadBookings();
    }
  }, [token, activeTab, search, paymentFilter, bookingFilter, loadBookings]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError('');
    try {
      const isSetup = Boolean(authStatus?.setupRequired);
      const endpoint = isSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const payload = isSetup ? { email, name, password } : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        error?: string;
        dbMode?: DbMode;
      };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Autentikasi gagal.');
        return;
      }
      setToken(data.token);
      setPassword('');
      if (data.dbMode) setDbMode(data.dbMode);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await apiFetch('/api/admin/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network error on logout
      }
    }
    setToken(null);
    setSelectedBooking(null);
    setPassword('');
  };

  const openBookingDetail = (b: BookingRecord) => {
    setSelectedBooking(b);
    setDrawerNotes(b.adminNotes || '');
    setDrawerMessage('');
  };

  const handleUpdateBooking = async (
    orderId: string,
    patch: Partial<{ bookingStatus: BookingStatus; paymentStatus: PaymentStatus; adminNotes: string }>
  ) => {
    const res = await apiFetch(`/api/admin/bookings/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as { booking?: BookingRecord; error?: string };
    if (!res.ok || !data.booking) {
      setDrawerMessage(data.error || 'Gagal memperbarui booking.');
      return;
    }
    setSelectedBooking(data.booking);
    setDrawerMessage('Booking diperbarui.');
    await loadBookings();
  };

  const handleSyncMidtrans = async (orderId: string) => {
    setSyncingOrderId(orderId);
    setDrawerMessage('');
    try {
      const res = await apiFetch(`/api/admin/bookings/${encodeURIComponent(orderId)}/sync`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        booking?: BookingRecord;
        emailDispatched?: boolean;
        error?: string;
      };
      if (!res.ok || !data.booking) {
        setDrawerMessage(data.error || 'Gagal sinkron status Midtrans.');
        return;
      }
      setSelectedBooking(data.booking);
      setDrawerMessage(
        data.emailDispatched
          ? `Status disinkronkan (${data.booking.paymentStatus}) & email konfirmasi terkirim.`
          : `Status disinkronkan: ${data.booking.paymentStatus}.`
      );
      await loadBookings();
    } finally {
      setSyncingOrderId(null);
    }
  };

  const handleCatalogChanged = async () => {
    await loadAllAdminData();
    await refreshCatalog();
  };

  /* ------------------------------------------------------------------------ */
  /* AUTH GATE                                                                */
  /* ------------------------------------------------------------------------ */
  if (loadingAuth && !token) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-slate-600 text-sm">
        Memeriksa status autentikasi admin...
      </div>
    );
  }

  if (!token) {
    const isSetup = Boolean(authStatus?.setupRequired);
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-7 shadow-xs">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                {SITE_CONFIG.brandName} Admin
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {SITE_CONFIG.adminSubtitle} · DB: <span className="font-mono">{dbMode}</span>
              </p>
            </div>
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center text-white"
              style={{ backgroundColor: ACCENT }}
            >
              <Lock className="w-4 h-4" />
            </div>
          </div>

          <div className="mb-5 pb-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">
              {isSetup ? 'Setup Akun Admin Pertama' : 'Masuk ke Dashboard'}
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {isSetup
                ? 'Belum ada akun admin terdaftar. Buat akun pertama Anda sekarang; form setup otomatis terkunci setelah akun dibuat.'
                : authStatus?.setupLockedByEnv
                  ? 'Akses dikunci oleh ADMIN_PASSWORD dari environment server.'
                  : 'Masukkan email dan password admin untuk mengelola booking dan katalog.'}
            </p>
          </div>

          {authError && (
            <div className="mb-4 px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5 text-xs">
            {isSetup && (
              <div>
                <label className="block text-slate-700 font-medium mb-1">Nama</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
            )}

            {!authStatus?.setupLockedByEnv && (
              <div>
                <label className="block text-slate-700 font-medium mb-1">Email Admin</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@goubudtrip.biz.id"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
            )}

            <div>
              <label className="block text-slate-700 font-medium mb-1">Password</label>
              <input
                type="password"
                required
                minLength={isSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'Minimal 8 karakter' : '••••••••'}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>

            <button
              type="submit"
              disabled={authSubmitting}
              style={{ backgroundColor: ACCENT }}
              className="w-full py-2.5 rounded-lg text-white text-xs font-semibold hover:opacity-90 transition disabled:opacity-60 cursor-pointer"
            >
              {authSubmitting
                ? 'Memproses...'
                : isSetup
                  ? 'Buat Akun Admin & Masuk'
                  : 'Masuk'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <Link to="/" className="inline-flex items-center gap-1 hover:text-slate-900">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke website</span>
            </Link>
            <span>Sesi tersimpan di memori tab</span>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* AUTHENTICATED DASHBOARD                                                  */
  /* ------------------------------------------------------------------------ */
  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: 'bookings', label: 'Bookings', icon: <LayoutList className="w-4 h-4" />, visible: SITE_CONFIG.modules.bookings },
    { id: 'tours', label: 'Paket Tour', icon: <MapIcon className="w-4 h-4" />, visible: SITE_CONFIG.modules.tours },
    { id: 'vehicles', label: 'Rental Mobil', icon: <Car className="w-4 h-4" />, visible: SITE_CONFIG.modules.rental },
    { id: 'addons', label: 'Add-on', icon: <PlusSquare className="w-4 h-4" />, visible: SITE_CONFIG.modules.addons },
    { id: 'settings', label: 'Pengaturan', icon: <Settings className="w-4 h-4" />, visible: SITE_CONFIG.modules.settings },
  ];

  const activeNav = navItems.filter((n) => n.visible);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-60 bg-white border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between md:block">
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {settings.brandName || SITE_CONFIG.brandName}
            </div>
            <div className="text-[11px] text-slate-500 font-mono">
              {SITE_CONFIG.adminSubtitle} · DB: {dbMode}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="md:hidden inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>

        <nav className="flex md:flex-col gap-1 p-2.5 overflow-x-auto flex-1">
          {activeNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                style={active ? { backgroundColor: '#f0f9ff', color: ACCENT } : undefined}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active ? '' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden md:flex flex-col gap-2 p-3 border-t border-slate-200 text-xs">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Lihat Storefront</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer text-left"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 whitespace-nowrap truncate">
            Admin / <span className="font-medium text-slate-900">{activeNav.find((n) => n.id === activeTab)?.label}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
              USD 1 = {formatIdr(settings.usdToIdrRate)} · DP {settings.defaultDpPercentage}%
            </span>
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Muat ulang</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-6 max-w-6xl w-full">
          {activeTab === 'bookings' && (
            <div className="space-y-5">
              {/* 4 Metric Summary Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Total Booking</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {summary.totalBookings}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Lunas / DP Paid</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                    {summary.paidBookings}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Menunggu Bayar</div>
                  <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                    {summary.pendingBookings}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Pendapatan Diterima</div>
                  <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 truncate">
                    {formatIdr(summary.totalPaidRevenueIdr)}
                  </div>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari order ID, nama tamu, WhatsApp, paket..."
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-sky-600"
                  />
                </div>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-sky-600"
                >
                  <option value="all">Semua Pembayaran</option>
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                  <option value="failed">Failed</option>
                  <option value="expired">Expired</option>
                </select>
                <select
                  value={bookingFilter}
                  onChange={(e) => setBookingFilter(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-sky-600"
                >
                  <option value="all">Semua Status Order</option>
                  <option value="new">New</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {/* Bookings Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
                      <th className="py-2.5 px-3">Order ID</th>
                      <th className="py-2.5 px-3">Tamu</th>
                      <th className="py-2.5 px-3">Layanan</th>
                      <th className="py-2.5 px-3">Tanggal</th>
                      <th className="py-2.5 px-3 text-right">Tagihan</th>
                      <th className="py-2.5 px-3">Pembayaran</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 px-4 text-center text-slate-500">
                          Belum ada data booking yang cocok. Booking baru dari checkout Midtrans atau API akan muncul di sini.
                        </td>
                      </tr>
                    ) : (
                      bookings.map((b) => (
                        <tr
                          key={b.orderId}
                          onClick={() => openBookingDetail(b)}
                          className="hover:bg-sky-50/40 cursor-pointer"
                        >
                          <td className="py-2.5 px-3 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                            {b.orderId}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-slate-900">{b.guestName}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{b.guestWhatsapp}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{b.itemTitle}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {b.tourDate}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            <div className="font-medium text-slate-900">{formatIdr(b.amountDueIdr)}</div>
                            <div className="text-[10px] text-slate-500">
                              {b.paymentType === 'dp' ? `DP ${b.dpPercentage}%` : 'Full'}
                            </div>
                          </td>
                          <td className={`py-2.5 px-3 capitalize whitespace-nowrap ${paymentStatusStyle(b.paymentStatus)}`}>
                            {b.paymentStatus}
                          </td>
                          <td className="py-2.5 px-3 capitalize text-slate-700 whitespace-nowrap">
                            {b.bookingStatus}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'tours' && (
            <ToursTab tours={tours} apiFetch={apiFetch} onChanged={handleCatalogChanged} />
          )}

          {activeTab === 'vehicles' && (
            <VehiclesTab vehicles={vehicles} apiFetch={apiFetch} onChanged={handleCatalogChanged} />
          )}

          {activeTab === 'addons' && (
            <AddonsTab addons={addons} apiFetch={apiFetch} onChanged={handleCatalogChanged} />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsTab
              settings={settings}
              dbMode={dbMode}
              integrations={integrations}
              apiFetch={apiFetch}
              onSaved={async (updated) => {
                setSettings(updated);
                await refreshCatalog();
              }}
            />
          )}
        </main>
      </div>

      {/* Booking Detail Drawer */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold font-mono text-slate-900">{selectedBooking.orderId}</h3>
                <p className="text-[11px] text-slate-500">{selectedBooking.itemTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {drawerMessage && (
                <div className="px-3 py-2 rounded-lg border border-sky-200 bg-sky-50 text-sky-900">
                  {drawerMessage}
                </div>
              )}

              <dl className="divide-y divide-slate-100">
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Tamu</dt>
                  <dd className="font-medium text-slate-900 text-right">{selectedBooking.guestName}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">WhatsApp</dt>
                  <dd className="font-mono text-slate-900">{selectedBooking.guestWhatsapp}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="text-slate-900">{selectedBooking.guestEmail || '-'}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Tanggal Tour</dt>
                  <dd className="font-mono text-slate-900">{selectedBooking.tourDate}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Peserta / Armada</dt>
                  <dd className="text-slate-900">{selectedBooking.guestCount} tamu · {selectedBooking.carsCount} mobil</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Jemput</dt>
                  <dd className="text-slate-900 text-right">{selectedBooking.pickupLocation || '-'}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Total Server</dt>
                  <dd className="font-mono tabular-nums text-right">
                    <div>USD ${selectedBooking.totalUsd.toFixed(2)}</div>
                    <div className="text-[11px] text-slate-500">{formatIdr(selectedBooking.totalIdr)}</div>
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Tagihan ({selectedBooking.paymentType === 'dp' ? `DP ${selectedBooking.dpPercentage}%` : 'Full'})</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900">{formatIdr(selectedBooking.amountDueIdr)}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Sisa Pelunasan</dt>
                  <dd className="font-mono tabular-nums text-slate-700">{formatIdr(selectedBooking.remainingBalanceIdr)}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Email Konfirmasi</dt>
                  <dd className="text-slate-700 font-mono text-[11px]">
                    {selectedBooking.emailSentAt ? selectedBooking.emailSentAt.slice(0, 19).replace('T', ' ') : 'Belum terkirim'}
                  </dd>
                </div>
              </dl>

              {selectedBooking.addons.length > 0 && (
                <div>
                  <div className="font-medium text-slate-700 mb-1">Add-on</div>
                  <ul className="space-y-1 text-slate-600">
                    {selectedBooking.addons.map((a) => (
                      <li key={a.id} className="flex justify-between">
                        <span>{a.name} × {a.quantity}</span>
                        <span className="font-mono tabular-nums">${a.subtotalUsd.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Status Order</label>
                  <select
                    value={selectedBooking.bookingStatus}
                    onChange={(e) =>
                      void handleUpdateBooking(selectedBooking.orderId, {
                        bookingStatus: e.target.value as BookingStatus,
                      })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="new">New</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Status Pembayaran</label>
                  <select
                    value={selectedBooking.paymentStatus}
                    onChange={(e) =>
                      void handleUpdateBooking(selectedBooking.orderId, {
                        paymentStatus: e.target.value as PaymentStatus,
                      })
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="paid">Paid</option>
                    <option value="failed">Failed</option>
                    <option value="expired">Expired</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Catatan Admin</label>
                <textarea
                  rows={3}
                  value={drawerNotes}
                  onChange={(e) => setDrawerNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateBooking(selectedBooking.orderId, { adminNotes: drawerNotes })
                  }
                  className="mt-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Simpan Catatan
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center gap-2">
              <a
                href={`https://wa.me/${sanitizeWhatsappNumber(selectedBooking.guestWhatsapp)}?text=${encodeURIComponent(
                  `Halo ${selectedBooking.guestName}, terkait booking ${selectedBooking.orderId} (${selectedBooking.itemTitle}) tanggal ${selectedBooking.tourDate}.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Tamu</span>
              </a>
              <button
                type="button"
                disabled={syncingOrderId === selectedBooking.orderId}
                onClick={() => void handleSyncMidtrans(selectedBooking.orderId)}
                style={{ backgroundColor: ACCENT }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingOrderId === selectedBooking.orderId ? 'animate-spin' : ''}`} />
                <span>Sinkron Midtrans</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
