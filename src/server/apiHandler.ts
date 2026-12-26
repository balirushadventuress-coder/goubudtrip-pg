import {
  resolveCorsOrigin,
  sanitizeExternalUrl,
  sanitizeWhatsappNumber,
  SITE_CONFIG,
} from '../shared/siteConfig';
import {
  generateOrderId,
  generateSessionToken,
  generateUuidLike,
  hashPassword,
  sha256Hex,
  slugifyId,
  timingSafeEqualStrings,
  verifyPassword,
} from '../shared/security';
import {
  AdminSessionRecord,
  BookingAddonSnapshot,
  BookingRecord,
  BookingStatus,
  CatalogAddon,
  CatalogTour,
  CatalogVehicle,
  PaymentStatus,
  RuntimeEnv,
} from '../shared/types';
import { BookingRepository, getRepository } from './repository';
import {
  buildPaymentConfig,
  createMidtransSnapTransaction,
  fetchMidtransStatus,
  mapMidtransPaymentStatus,
  MidtransStatusPayload,
  sendBookingEmailsResend,
  verifyGrossAmountMatches,
  verifyMidtransSignature,
} from './integrations';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function corsHeaders(request: Request): Headers {
  const origin = resolveCorsOrigin(request.headers.get('Origin'));
  const headers = new Headers();
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Vary', 'Origin');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return headers;
}

function jsonResponse(request: Request, body: unknown, status = 200): Response {
  const headers = corsHeaders(request);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers });
}

async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text.trim()) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function requireAdminSession(
  request: Request,
  repo: BookingRepository
): Promise<AdminSessionRecord | Response> {
  const token = extractBearerToken(request);
  if (!token) {
    return jsonResponse(request, { error: 'Unauthorized: token diperlukan.' }, 401);
  }
  const tokenHash = await sha256Hex(token);
  const session = await repo.findSessionByTokenHash(tokenHash);
  if (!session) {
    return jsonResponse(request, { error: 'Unauthorized: sesi tidak valid atau sudah berakhir.' }, 401);
  }
  return session;
}

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  return sanitizeExternalUrl(raw);
}

function normalizePositiveNumber(value: unknown, fallback = 0, max = 100000000): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(max, n);
}

async function applyVerifiedPaymentUpdate(
  env: RuntimeEnv,
  repo: BookingRepository,
  booking: BookingRecord,
  statusPayload: MidtransStatusPayload
): Promise<{ booking: BookingRecord; emailDispatched: boolean }> {
  if (!verifyGrossAmountMatches(statusPayload.gross_amount, booking.amountDueIdr)) {
    throw new Error('Nominal gross_amount tidak sesuai dengan tagihan server.');
  }

  const mappedStatus = mapMidtransPaymentStatus(
    statusPayload.transaction_status,
    statusPayload.fraud_status
  );

  const nextBookingStatus: BookingStatus =
    mappedStatus === 'paid' && booking.bookingStatus === 'new'
      ? 'confirmed'
      : booking.bookingStatus;

  const updated =
    (await repo.updateBooking(booking.orderId, {
      paymentStatus: mappedStatus,
      bookingStatus: nextBookingStatus,
      midtransTransactionStatus: statusPayload.transaction_status || booking.midtransTransactionStatus,
      midtransPaymentType: statusPayload.payment_type || booking.midtransPaymentType,
      midtransFraudStatus: statusPayload.fraud_status || booking.midtransFraudStatus,
    })) || booking;

  let emailDispatched = false;
  if (mappedStatus === 'paid' && !updated.emailSentAt) {
    const nowIso = new Date().toISOString();
    const claimed = await repo.markEmailSentIfUnset(updated.orderId, nowIso);
    if (claimed) {
      const settings = await repo.getSettings();
      const refreshed: BookingRecord = { ...updated, emailSentAt: nowIso };
      const sent = await sendBookingEmailsResend(env, refreshed, settings);
      emailDispatched = sent;
      if (!sent) {
        // Keep email_sent_at cleared only when RESEND_API_KEY is missing? Wait: mark if key configured so retries don't spam; if key absent allow later send.
        if (!String(env.RESEND_API_KEY || '').trim()) {
          await repo.updateBooking(updated.orderId, { emailSentAt: null });
          updated.emailSentAt = null;
        } else {
          updated.emailSentAt = nowIso;
        }
      } else {
        updated.emailSentAt = nowIso;
      }
    }
  }

  return { booking: updated, emailDispatched };
}

export async function handleApiRequest(request: Request, env: RuntimeEnv): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  try {
    const repo = getRepository(env);
    await repo.ensureReady();

    // ---------------------------------------------------------
    // HEALTH CHECK
    // ---------------------------------------------------------
    if (method === 'GET' && path === '/api/health') {
      return jsonResponse(request, {
        ok: true,
        brand: SITE_CONFIG.brandName,
        dbMode: repo.mode,
      });
    }

    // ---------------------------------------------------------
    // PUBLIC CATALOG & PAYMENT CONFIG
    // ---------------------------------------------------------
    if (method === 'GET' && path === '/api/catalog') {
      const [tours, vehicles, addons, settings] = await Promise.all([
        repo.listTours(true),
        repo.listVehicles(true),
        repo.listAddons(true),
        repo.getSettings(),
      ]);
      return jsonResponse(request, {
        tours,
        vehicles,
        addons,
        settings,
        dbMode: repo.mode,
      });
    }

    if (method === 'GET' && path === '/api/payment/config') {
      const settings = await repo.getSettings();
      return jsonResponse(request, buildPaymentConfig(env, settings));
    }

    // ---------------------------------------------------------
    // PUBLIC BOOKING & MIDTRANS FLOW
    // ---------------------------------------------------------
    if (method === 'POST' && path === '/api/bookings/create-transaction') {
      const body = await readJsonBody<{
        itemType?: string;
        itemId?: string;
        tourDate?: string;
        guestName?: string;
        guestEmail?: string;
        guestWhatsapp?: string;
        guestCount?: number;
        pickupLocation?: string;
        specialNotes?: string;
        paymentType?: string;
        addonIds?: string[];
      }>(request);

      if (!body) {
        return jsonResponse(request, { error: 'Payload JSON tidak valid.' }, 400);
      }

      const itemType = body.itemType === 'vehicle' ? 'vehicle' : 'tour';
      const itemId = String(body.itemId || '').trim();
      const tourDate = String(body.tourDate || '').trim();
      const guestName = String(body.guestName || '').trim().slice(0, 120);
      const guestEmail = String(body.guestEmail || '').trim().slice(0, 160);
      const guestWhatsapp = sanitizeWhatsappNumber(String(body.guestWhatsapp || ''));
      const guestCount = Math.max(1, Math.min(50, Math.floor(Number(body.guestCount) || 1)));
      const pickupLocation = String(body.pickupLocation || '').trim().slice(0, 240);
      const specialNotes = String(body.specialNotes || '').trim().slice(0, 1000);
      const paymentType = body.paymentType === 'full' ? 'full' : 'dp';

      if (!itemId || !tourDate || !guestName || !String(body.guestWhatsapp || '').trim()) {
        return jsonResponse(
          request,
          { error: 'Mohon lengkapi paket, tanggal, nama lengkap, dan nomor WhatsApp.' },
          400
        );
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tourDate)) {
        return jsonResponse(request, { error: 'Format tanggal harus YYYY-MM-DD.' }, 400);
      }

      const settings = await repo.getSettings();
      let itemTitle = '';
      let unitPriceUsd = 0;
      let carsCount = 1;

      if (itemType === 'tour') {
        const tour = await repo.getTourById(itemId);
        if (!tour || !tour.isActive) {
          return jsonResponse(request, { error: 'Paket tour tidak ditemukan atau sedang nonaktif.' }, 404);
        }
        itemTitle = tour.titleEn || tour.title;
        unitPriceUsd = tour.priceUsd;
        carsCount = Math.max(1, Math.ceil(guestCount / 5));
      } else {
        const vehicle = await repo.getVehicleById(itemId);
        if (!vehicle || !vehicle.isActive) {
          return jsonResponse(request, { error: 'Kendaraan tidak ditemukan atau sedang nonaktif.' }, 404);
        }
        itemTitle = vehicle.name;
        unitPriceUsd = vehicle.priceUsdPerDay;
        carsCount = Math.max(1, Math.ceil(guestCount / Math.max(1, vehicle.capacity)));
      }

      // Strictly recalculate base price & add-ons server-side from database
      const baseTotalUsd = Math.round(unitPriceUsd * carsCount * 100) / 100;
      const requestedAddonIds = Array.isArray(body.addonIds)
        ? Array.from(new Set(body.addonIds.map((v) => String(v).trim()).filter(Boolean)))
        : [];
      const activeAddons = await repo.listAddons(true);
      const addonSnapshots: BookingAddonSnapshot[] = [];
      let addonsTotalUsd = 0;

      for (const addonId of requestedAddonIds) {
        const found = activeAddons.find((a) => a.id === addonId);
        if (!found) continue;
        const qty =
          found.pricingUnit === 'per_guest'
            ? guestCount
            : found.pricingUnit === 'per_car'
              ? carsCount
              : 1;
        const subtotalUsd = Math.round(found.priceUsd * qty * 100) / 100;
        addonsTotalUsd += subtotalUsd;
        addonSnapshots.push({
          id: found.id,
          name: found.name,
          priceUsd: found.priceUsd,
          pricingUnit: found.pricingUnit,
          quantity: qty,
          subtotalUsd,
        });
      }

      const totalUsd = Math.round((baseTotalUsd + addonsTotalUsd) * 100) / 100;
      const usdToIdrRate = Math.max(1000, settings.usdToIdrRate);
      const totalIdr = Math.round(totalUsd * usdToIdrRate);
      const dpPercentage = paymentType === 'full' ? 100 : settings.defaultDpPercentage;
      const amountDueIdr =
        paymentType === 'full'
          ? totalIdr
          : Math.max(1000, Math.round((totalIdr * dpPercentage) / 100));
      const remainingBalanceIdr = Math.max(0, totalIdr - amountDueIdr);

      const nowIso = new Date().toISOString();
      const orderId = generateOrderId();

      const booking: BookingRecord = {
        orderId,
        itemType,
        itemId: itemType === 'tour' ? (await repo.getTourById(itemId))!.id : itemId,
        itemTitle,
        tourDate,
        guestName,
        guestEmail,
        guestWhatsapp,
        guestCount,
        carsCount,
        pickupLocation,
        specialNotes,
        addons: addonSnapshots,
        baseTotalUsd,
        addonsTotalUsd,
        totalUsd,
        usdToIdrRate,
        totalIdr,
        paymentType,
        dpPercentage,
        amountDueIdr,
        remainingBalanceIdr,
        paymentStatus: 'pending',
        bookingStatus: 'new',
        midtransToken: null,
        midtransRedirectUrl: null,
        midtransTransactionStatus: 'pending',
        midtransPaymentType: null,
        midtransFraudStatus: null,
        emailSentAt: null,
        adminNotes: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const paymentConfig = buildPaymentConfig(env, settings);
      let snapToken: string | null = null;
      let redirectUrl: string | null = null;

      if (paymentConfig.enabled) {
        const snap = await createMidtransSnapTransaction(env, booking);
        snapToken = snap.token;
        redirectUrl = snap.redirectUrl;
        booking.midtransToken = snapToken;
        booking.midtransRedirectUrl = redirectUrl;
      }

      await repo.createBooking(booking);

      // Notify admin immediately when order is saved without Midtrans online payment
      if (!paymentConfig.enabled && String(env.RESEND_API_KEY || '').trim()) {
        const sent = await sendBookingEmailsResend(env, booking, settings);
        if (sent) {
          await repo.markEmailSentIfUnset(orderId, new Date().toISOString());
        }
      }

      return jsonResponse(
        request,
        {
          orderId: booking.orderId,
          booking,
          midtransEnabled: paymentConfig.enabled,
          snapToken,
          redirectUrl,
          snapJsUrl: paymentConfig.snapJsUrl,
          clientKey: paymentConfig.clientKey,
        },
        201
      );
    }

    if (method === 'POST' && (path === '/api/bookings/midtrans-webhook' || path === '/api/payment/webhook')) {
      const serverKey = String(env.MIDTRANS_SERVER_KEY || '').trim();
      if (!serverKey) {
        return jsonResponse(request, { error: 'Midtrans belum dikonfigurasi.' }, 503);
      }
      const payload = await readJsonBody<MidtransStatusPayload>(request);
      if (!payload || !payload.order_id) {
        return jsonResponse(request, { error: 'Webhook payload tidak valid.' }, 400);
      }

      // Safely acknowledge Midtrans Dashboard "Test notification URL" pings without mutating DB state
      if (String(payload.order_id).startsWith('payment_notif_test_')) {
        return jsonResponse(request, {
          ok: true,
          test: true,
          message: 'Webhook Midtrans aktif dan siap menerima notifikasi transaksi.',
        });
      }

      const validSig = await verifyMidtransSignature(payload, serverKey);
      if (!validSig) {
        return jsonResponse(request, { error: 'Signature Midtrans tidak valid.' }, 403);
      }

      const booking = await repo.getBookingByOrderId(payload.order_id);
      if (!booking) {
        return jsonResponse(request, { error: 'Booking tidak ditemukan.' }, 404);
      }

      // Mandatory double-check against Midtrans v2 status API
      const verifiedStatus = await fetchMidtransStatus(env, payload.order_id);
      const result = await applyVerifiedPaymentUpdate(env, repo, booking, verifiedStatus);

      return jsonResponse(request, {
        ok: true,
        orderId: result.booking.orderId,
        paymentStatus: result.booking.paymentStatus,
        bookingStatus: result.booking.bookingStatus,
        emailDispatched: result.emailDispatched,
      });
    }

    if (method === 'POST' && path === '/api/bookings/verify-status') {
      const body = await readJsonBody<{ orderId?: string }>(request);
      const orderId = String(body?.orderId || '').trim();
      if (!orderId) {
        return jsonResponse(request, { error: 'orderId wajib diisi.' }, 400);
      }
      const booking = await repo.getBookingByOrderId(orderId);
      if (!booking) {
        return jsonResponse(request, { error: 'Booking tidak ditemukan.' }, 404);
      }
      if (!String(env.MIDTRANS_SERVER_KEY || '').trim()) {
        return jsonResponse(request, {
          ok: true,
          orderId: booking.orderId,
          paymentStatus: booking.paymentStatus,
          bookingStatus: booking.bookingStatus,
          midtransEnabled: false,
        });
      }
      const verifiedStatus = await fetchMidtransStatus(env, orderId);
      const result = await applyVerifiedPaymentUpdate(env, repo, booking, verifiedStatus);
      return jsonResponse(request, {
        ok: true,
        orderId: result.booking.orderId,
        paymentStatus: result.booking.paymentStatus,
        bookingStatus: result.booking.bookingStatus,
        emailDispatched: result.emailDispatched,
      });
    }

    // ---------------------------------------------------------
    // ADMIN AUTH ROUTES
    // ---------------------------------------------------------
    const envAdminPassword = String(env.ADMIN_PASSWORD || '').trim();
    const setupLockedByEnv = Boolean(envAdminPassword);

    if (method === 'GET' && path === '/api/admin/auth/status') {
      const adminCount = await repo.countAdminUsers();
      const hasAdminUsers = adminCount > 0;
      const setupRequired = !setupLockedByEnv && !hasAdminUsers;
      let user: { id: string; email: string; name: string } | null = null;
      const token = extractBearerToken(request);
      if (token) {
        const session = await repo.findSessionByTokenHash(await sha256Hex(token));
        if (session) {
          user = { id: session.userId, email: session.email, name: session.name };
        }
      }
      return jsonResponse(request, {
        setupRequired,
        setupLockedByEnv,
        hasAdminUsers,
        authenticated: Boolean(user),
        dbMode: repo.mode,
        user,
      });
    }

    if (method === 'POST' && path === '/api/admin/auth/setup') {
      if (setupLockedByEnv) {
        return jsonResponse(
          request,
          { error: 'Setup admin dinonaktifkan karena ADMIN_PASSWORD sudah dikonfigurasi di server.' },
          409
        );
      }
      const existingCount = await repo.countAdminUsers();
      if (existingCount > 0) {
        return jsonResponse(
          request,
          { error: 'Akun admin pertama sudah terdaftar. Silakan login.' },
          409
        );
      }
      const body = await readJsonBody<{ email?: string; name?: string; password?: string }>(request);
      const email = String(body?.email || '').trim().toLowerCase();
      const name = String(body?.name || 'Admin').trim().slice(0, 80);
      const password = String(body?.password || '');

      if (!email || !email.includes('@')) {
        return jsonResponse(request, { error: 'Masukkan alamat email yang valid.' }, 400);
      }
      if (password.length < 8) {
        return jsonResponse(request, { error: 'Password minimal 8 karakter.' }, 400);
      }

      const { hash, salt, iterations } = await hashPassword(password);
      const userId = generateUuidLike();
      const nowIso = new Date().toISOString();

      await repo.createAdminUser({
        id: userId,
        email,
        name: name || 'Admin',
        passwordHash: hash,
        passwordSalt: salt,
        iterations,
        createdAt: nowIso,
      });

      const rawToken = generateSessionToken();
      const tokenHash = await sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

      await repo.createSession({
        tokenHash,
        userId,
        email,
        name: name || 'Admin',
        expiresAt,
        createdAt: nowIso,
      });

      return jsonResponse(
        request,
        {
          token: rawToken,
          expiresAt,
          user: { id: userId, email, name: name || 'Admin' },
          dbMode: repo.mode,
        },
        201
      );
    }

    if (method === 'POST' && path === '/api/admin/auth/login') {
      const body = await readJsonBody<{ email?: string; password?: string }>(request);
      const email = String(body?.email || '').trim().toLowerCase();
      const password = String(body?.password || '');

      if (!password) {
        return jsonResponse(request, { error: 'Password wajib diisi.' }, 400);
      }

      let authenticatedUser: { id: string; email: string; name: string } | null = null;

      if (setupLockedByEnv) {
        // Configured env ADMIN_PASSWORD overrides any claimed DB admin password
        if (timingSafeEqualStrings(password, envAdminPassword)) {
          authenticatedUser = {
            id: 'env-admin',
            email: email || String(env.ADMIN_EMAIL || SITE_CONFIG.adminNotificationEmail),
            name: 'Admin',
          };
        }
      } else {
        if (!email) {
          return jsonResponse(request, { error: 'Email wajib diisi.' }, 400);
        }
        const user = await repo.findAdminByEmail(email);
        if (user && (await verifyPassword(password, user.passwordHash, user.passwordSalt, user.iterations))) {
          authenticatedUser = { id: user.id, email: user.email, name: user.name };
        }
      }

      if (!authenticatedUser) {
        return jsonResponse(request, { error: 'Email atau password salah.' }, 401);
      }

      const rawToken = generateSessionToken();
      const tokenHash = await sha256Hex(rawToken);
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

      await repo.createSession({
        tokenHash,
        userId: authenticatedUser.id,
        email: authenticatedUser.email,
        name: authenticatedUser.name,
        expiresAt,
        createdAt: nowIso,
      });

      return jsonResponse(request, {
        token: rawToken,
        expiresAt,
        user: authenticatedUser,
        dbMode: repo.mode,
      });
    }

    if (method === 'POST' && path === '/api/admin/auth/logout') {
      const token = extractBearerToken(request);
      if (token) {
        await repo.deleteSessionByTokenHash(await sha256Hex(token));
      }
      return jsonResponse(request, { ok: true });
    }

    // ---------------------------------------------------------
    // PROTECTED ADMIN ROUTES
    // ---------------------------------------------------------
    if (path.startsWith('/api/admin/')) {
      const sessionOrRes = await requireAdminSession(request, repo);
      if (sessionOrRes instanceof Response) return sessionOrRes;

      // BOOKINGS
      if (method === 'GET' && path === '/api/admin/bookings') {
        const data = await repo.listBookings({
          search: url.searchParams.get('search') || '',
          paymentStatus: url.searchParams.get('paymentStatus') || 'all',
          bookingStatus: url.searchParams.get('bookingStatus') || 'all',
        });
        return jsonResponse(request, { ...data, dbMode: repo.mode });
      }

      const bookingSyncMatch = path.match(/^\/api\/admin\/bookings\/([^/]+)\/sync$/);
      if (method === 'POST' && bookingSyncMatch) {
        const orderId = decodeURIComponent(bookingSyncMatch[1]);
        const booking = await repo.getBookingByOrderId(orderId);
        if (!booking) {
          return jsonResponse(request, { error: 'Booking tidak ditemukan.' }, 404);
        }
        if (!String(env.MIDTRANS_SERVER_KEY || '').trim()) {
          return jsonResponse(
            request,
            { error: 'MIDTRANS_SERVER_KEY belum dikonfigurasi di server.' },
            400
          );
        }
        const statusPayload = await fetchMidtransStatus(env, orderId);
        const result = await applyVerifiedPaymentUpdate(env, repo, booking, statusPayload);
        return jsonResponse(request, {
          ok: true,
          booking: result.booking,
          emailDispatched: result.emailDispatched,
        });
      }

      const bookingPatchMatch = path.match(/^\/api\/admin\/bookings\/([^/]+)$/);
      if (method === 'PATCH' && bookingPatchMatch) {
        const orderId = decodeURIComponent(bookingPatchMatch[1]);
        const body = await readJsonBody<{
          bookingStatus?: BookingStatus;
          paymentStatus?: PaymentStatus;
          adminNotes?: string;
        }>(request);
        if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);

        const validBookingStatuses: BookingStatus[] = ['new', 'confirmed', 'completed', 'cancelled'];
        const validPaymentStatuses: PaymentStatus[] = ['pending', 'paid', 'failed', 'expired', 'refunded'];

        const patch: Partial<Pick<BookingRecord, 'bookingStatus' | 'paymentStatus' | 'adminNotes'>> = {};
        if (body.bookingStatus && validBookingStatuses.includes(body.bookingStatus)) {
          patch.bookingStatus = body.bookingStatus;
        }
        if (body.paymentStatus && validPaymentStatuses.includes(body.paymentStatus)) {
          patch.paymentStatus = body.paymentStatus;
        }
        if (typeof body.adminNotes === 'string') {
          patch.adminNotes = body.adminNotes.slice(0, 2000);
        }
        const updated = await repo.updateBooking(orderId, patch);
        if (!updated) return jsonResponse(request, { error: 'Booking tidak ditemukan.' }, 404);
        return jsonResponse(request, { booking: updated });
      }

      // TOURS CRUD
      if (method === 'GET' && path === '/api/admin/tours') {
        return jsonResponse(request, { tours: await repo.listTours(false), dbMode: repo.mode });
      }

      if (method === 'POST' && path === '/api/admin/tours') {
        const body = await readJsonBody<Record<string, unknown>>(request);
        if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
        const title = String(body.title || '').trim();
        if (!title) return jsonResponse(request, { error: 'Judul paket wajib diisi.' }, 400);
        const rawSlug = slugifyId(String(body.slug || body.id || title)) || generateUuidLike().slice(0, 8);
        const existing = await repo.getTourById(rawSlug);
        const finalId = existing ? `${rawSlug}-${generateUuidLike().slice(0, 4)}` : rawSlug;
        const nowIso = new Date().toISOString();

        const tour: CatalogTour = {
          id: finalId,
          slug: finalId,
          title,
          titleEn: String(body.titleEn || title).trim(),
          tag: String(body.tag || 'Private Tour').trim(),
          duration: String(body.duration || 'Hingga 10 Jam (Full Day)').trim(),
          durationEn: String(body.durationEn || 'Up to 10 hours').trim(),
          priceUsd: normalizePositiveNumber(body.priceUsd, 45, 100000),
          priceNote: String(body.priceNote || '/ mobil (hingga 10 jam)').trim(),
          priceNoteEn: String(body.priceNoteEn || '/ car (up to 10 hours)').trim(),
          rating: Math.min(5, Math.max(1, Number(body.rating) || 5)),
          reviewsCount: Math.max(0, Math.floor(Number(body.reviewsCount) || 0)),
          imageUrl: normalizeImageUrl(body.imageUrl),
          description: String(body.description || '').trim(),
          descriptionEn: String(body.descriptionEn || body.description || '').trim(),
          destinations: parseStringArray(body.destinations),
          inclusions: parseStringArray(body.inclusions),
          inclusionsEn: parseStringArray(body.inclusionsEn || body.inclusions),
          exclusions: parseStringArray(body.exclusions),
          exclusionsEn: parseStringArray(body.exclusionsEn || body.exclusions),
          extraHourNote: String(body.extraHourNote || '').trim(),
          extraHourNoteEn: String(body.extraHourNoteEn || '').trim(),
          ctaText: String(body.ctaText || 'BOOK YOUR TOUR').trim(),
          ctaTextEn: String(body.ctaTextEn || 'BOOK YOUR TOUR').trim(),
          surchargeNote: String(body.surchargeNote || '').trim(),
          surchargeNoteEn: String(body.surchargeNoteEn || '').trim(),
          itinerary: Array.isArray(body.itinerary) ? body.itinerary : [],
          isActive: body.isActive !== false,
          sortOrder: Math.max(0, Math.floor(Number(body.sortOrder) || 99)),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await repo.createTour(tour);
        return jsonResponse(request, { tour }, 201);
      }

      const tourIdMatch = path.match(/^\/api\/admin\/tours\/([^/]+)$/);
      if (tourIdMatch) {
        const id = decodeURIComponent(tourIdMatch[1]);
        if (method === 'PUT' || method === 'PATCH') {
          const body = await readJsonBody<Record<string, unknown>>(request);
          if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
          const patch: Partial<CatalogTour> = {};
          if (body.title !== undefined) patch.title = String(body.title).trim();
          if (body.titleEn !== undefined) patch.titleEn = String(body.titleEn).trim();
          if (body.tag !== undefined) patch.tag = String(body.tag).trim();
          if (body.duration !== undefined) patch.duration = String(body.duration).trim();
          if (body.durationEn !== undefined) patch.durationEn = String(body.durationEn).trim();
          if (body.priceUsd !== undefined) patch.priceUsd = normalizePositiveNumber(body.priceUsd, 0, 100000);
          if (body.priceNote !== undefined) patch.priceNote = String(body.priceNote).trim();
          if (body.priceNoteEn !== undefined) patch.priceNoteEn = String(body.priceNoteEn).trim();
          if (body.rating !== undefined) patch.rating = Math.min(5, Math.max(1, Number(body.rating) || 5));
          if (body.reviewsCount !== undefined) patch.reviewsCount = Math.max(0, Math.floor(Number(body.reviewsCount) || 0));
          if (body.imageUrl !== undefined) patch.imageUrl = normalizeImageUrl(body.imageUrl);
          if (body.description !== undefined) patch.description = String(body.description).trim();
          if (body.descriptionEn !== undefined) patch.descriptionEn = String(body.descriptionEn).trim();
          if (body.destinations !== undefined) patch.destinations = parseStringArray(body.destinations);
          if (body.inclusions !== undefined) patch.inclusions = parseStringArray(body.inclusions);
          if (body.inclusionsEn !== undefined) patch.inclusionsEn = parseStringArray(body.inclusionsEn);
          if (body.exclusions !== undefined) patch.exclusions = parseStringArray(body.exclusions);
          if (body.exclusionsEn !== undefined) patch.exclusionsEn = parseStringArray(body.exclusionsEn);
          if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);
          if (body.sortOrder !== undefined) patch.sortOrder = Math.max(0, Math.floor(Number(body.sortOrder) || 0));
          const updated = await repo.updateTour(id, patch);
          if (!updated) return jsonResponse(request, { error: 'Paket tour tidak ditemukan.' }, 404);
          return jsonResponse(request, { tour: updated });
        }
        if (method === 'DELETE') {
          const result = await repo.deleteTour(id);
          if (!result.deleted && !result.softDisabled) {
            return jsonResponse(request, { error: 'Paket tour tidak ditemukan.' }, 404);
          }
          return jsonResponse(request, result);
        }
      }

      // VEHICLES CRUD
      if (method === 'GET' && path === '/api/admin/vehicles') {
        return jsonResponse(request, { vehicles: await repo.listVehicles(false), dbMode: repo.mode });
      }

      if (method === 'POST' && path === '/api/admin/vehicles') {
        const body = await readJsonBody<Record<string, unknown>>(request);
        if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
        const name = String(body.name || '').trim();
        if (!name) return jsonResponse(request, { error: 'Nama kendaraan wajib diisi.' }, 400);
        const rawId = slugifyId(String(body.id || name)) || generateUuidLike().slice(0, 8);
        const existing = await repo.getVehicleById(rawId);
        const finalId = existing ? `${rawId}-${generateUuidLike().slice(0, 4)}` : rawId;
        const nowIso = new Date().toISOString();

        const vehicle: CatalogVehicle = {
          id: finalId,
          name,
          imageUrl: normalizeImageUrl(body.imageUrl),
          capacity: Math.max(1, Math.min(60, Math.floor(Number(body.capacity) || 5))),
          priceUsdPerDay: normalizePositiveNumber(body.priceUsdPerDay, 45, 50000),
          priceNote: String(body.priceNote || '/ hari (dengan driver)').trim(),
          transmission: String(body.transmission || 'Automatic').trim(),
          isActive: body.isActive !== false,
          sortOrder: Math.max(0, Math.floor(Number(body.sortOrder) || 99)),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await repo.createVehicle(vehicle);
        return jsonResponse(request, { vehicle }, 201);
      }

      const vehicleIdMatch = path.match(/^\/api\/admin\/vehicles\/([^/]+)$/);
      if (vehicleIdMatch) {
        const id = decodeURIComponent(vehicleIdMatch[1]);
        if (method === 'PUT' || method === 'PATCH') {
          const body = await readJsonBody<Record<string, unknown>>(request);
          if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
          const patch: Partial<CatalogVehicle> = {};
          if (body.name !== undefined) patch.name = String(body.name).trim();
          if (body.imageUrl !== undefined) patch.imageUrl = normalizeImageUrl(body.imageUrl);
          if (body.capacity !== undefined) patch.capacity = Math.max(1, Math.min(60, Math.floor(Number(body.capacity) || 5)));
          if (body.priceUsdPerDay !== undefined) patch.priceUsdPerDay = normalizePositiveNumber(body.priceUsdPerDay, 0, 50000);
          if (body.priceNote !== undefined) patch.priceNote = String(body.priceNote).trim();
          if (body.transmission !== undefined) patch.transmission = String(body.transmission).trim();
          if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);
          if (body.sortOrder !== undefined) patch.sortOrder = Math.max(0, Math.floor(Number(body.sortOrder) || 0));
          const updated = await repo.updateVehicle(id, patch);
          if (!updated) return jsonResponse(request, { error: 'Kendaraan tidak ditemukan.' }, 404);
          return jsonResponse(request, { vehicle: updated });
        }
        if (method === 'DELETE') {
          const result = await repo.deleteVehicle(id);
          if (!result.deleted && !result.softDisabled) {
            return jsonResponse(request, { error: 'Kendaraan tidak ditemukan.' }, 404);
          }
          return jsonResponse(request, result);
        }
      }

      // ADDONS CRUD
      if (method === 'GET' && path === '/api/admin/addons') {
        return jsonResponse(request, { addons: await repo.listAddons(false), dbMode: repo.mode });
      }

      if (method === 'POST' && path === '/api/admin/addons') {
        const body = await readJsonBody<Record<string, unknown>>(request);
        if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
        const name = String(body.name || '').trim();
        if (!name) return jsonResponse(request, { error: 'Nama add-on wajib diisi.' }, 400);
        const rawId = slugifyId(String(body.id || name)) || generateUuidLike().slice(0, 8);
        const existing = await repo.getAddonById(rawId);
        const finalId = existing ? `${rawId}-${generateUuidLike().slice(0, 4)}` : rawId;
        const unit = String(body.pricingUnit || 'per_booking');
        const nowIso = new Date().toISOString();

        const addon: CatalogAddon = {
          id: finalId,
          name,
          nameEn: String(body.nameEn || name).trim(),
          description: String(body.description || '').trim(),
          priceUsd: normalizePositiveNumber(body.priceUsd, 0, 50000),
          pricingUnit: unit === 'per_guest' || unit === 'per_car' ? unit : 'per_booking',
          isActive: body.isActive !== false,
          sortOrder: Math.max(0, Math.floor(Number(body.sortOrder) || 99)),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await repo.createAddon(addon);
        return jsonResponse(request, { addon }, 201);
      }

      const addonIdMatch = path.match(/^\/api\/admin\/addons\/([^/]+)$/);
      if (addonIdMatch) {
        const id = decodeURIComponent(addonIdMatch[1]);
        if (method === 'PUT' || method === 'PATCH') {
          const body = await readJsonBody<Record<string, unknown>>(request);
          if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
          const patch: Partial<CatalogAddon> = {};
          if (body.name !== undefined) patch.name = String(body.name).trim();
          if (body.nameEn !== undefined) patch.nameEn = String(body.nameEn).trim();
          if (body.description !== undefined) patch.description = String(body.description).trim();
          if (body.priceUsd !== undefined) patch.priceUsd = normalizePositiveNumber(body.priceUsd, 0, 50000);
          if (body.pricingUnit !== undefined) {
            const unit = String(body.pricingUnit);
            patch.pricingUnit = unit === 'per_guest' || unit === 'per_car' ? unit : 'per_booking';
          }
          if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);
          if (body.sortOrder !== undefined) patch.sortOrder = Math.max(0, Math.floor(Number(body.sortOrder) || 0));
          const updated = await repo.updateAddon(id, patch);
          if (!updated) return jsonResponse(request, { error: 'Add-on tidak ditemukan.' }, 404);
          return jsonResponse(request, { addon: updated });
        }
        if (method === 'DELETE') {
          const result = await repo.deleteAddon(id);
          if (!result.deleted && !result.softDisabled) {
            return jsonResponse(request, { error: 'Add-on tidak ditemukan.' }, 404);
          }
          return jsonResponse(request, result);
        }
      }

      // SETTINGS
      if (method === 'GET' && path === '/api/admin/settings') {
        const settings = await repo.getSettings();
        return jsonResponse(request, {
          settings,
          dbMode: repo.mode,
          integrations: {
            midtransConfigured: Boolean(
              String(env.MIDTRANS_CLIENT_KEY || '').trim() && String(env.MIDTRANS_SERVER_KEY || '').trim()
            ),
            midtransProduction: String(env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true',
            resendConfigured: Boolean(String(env.RESEND_API_KEY || '').trim()),
            envAdminPasswordActive: setupLockedByEnv,
          },
        });
      }

      if (method === 'PUT' && path === '/api/admin/settings') {
        const body = await readJsonBody<Record<string, unknown>>(request);
        if (!body) return jsonResponse(request, { error: 'Payload tidak valid.' }, 400);
        const patch: Partial<{
          brandName: string;
          usdToIdrRate: number;
          defaultDpPercentage: number;
          adminWhatsapp: string;
        }> = {};
        if (body.brandName !== undefined) {
          const bn = String(body.brandName).trim().slice(0, 80);
          if (bn) patch.brandName = bn;
        }
        if (body.usdToIdrRate !== undefined) {
          const rate = Math.round(Number(body.usdToIdrRate));
          if (!Number.isFinite(rate) || rate < 1000 || rate > 100000) {
            return jsonResponse(request, { error: 'Kurs USD ke IDR harus antara 1.000 dan 100.000.' }, 400);
          }
          patch.usdToIdrRate = rate;
        }
        if (body.defaultDpPercentage !== undefined) {
          const dp = Math.round(Number(body.defaultDpPercentage));
          if (!Number.isFinite(dp) || dp < 1 || dp > 100) {
            return jsonResponse(request, { error: 'Persentase DP harus antara 1% dan 100%.' }, 400);
          }
          patch.defaultDpPercentage = dp;
        }
        if (body.adminWhatsapp !== undefined) {
          patch.adminWhatsapp = sanitizeWhatsappNumber(String(body.adminWhatsapp));
        }
        const updated = await repo.updateSettings(patch);
        return jsonResponse(request, { settings: updated, dbMode: repo.mode });
      }
    }

    return jsonResponse(request, { error: 'Endpoint API tidak ditemukan.' }, 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    return jsonResponse(request, { error: message }, 500);
  }
}
