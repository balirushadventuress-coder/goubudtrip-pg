import { SITE_CONFIG } from '../shared/siteConfig';
import { escapeHtml, sha512Hex, timingSafeEqualStrings } from '../shared/security';
import { AppSettings, BookingRecord, PaymentConfigResponse, PaymentStatus, RuntimeEnv } from '../shared/types';

export interface MidtransStatusPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  transaction_status: string;
  fraud_status?: string;
  payment_type?: string;
  signature_key?: string;
}

export function getMidtransEndpoints(isProduction: boolean) {
  return {
    snapUrl: isProduction
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions',
    snapJsUrl: isProduction
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js',
    statusBaseUrl: isProduction
      ? 'https://api.midtrans.com/v2'
      : 'https://api.sandbox.midtrans.com/v2',
  };
}

export function buildPaymentConfig(env: RuntimeEnv, settings: AppSettings): PaymentConfigResponse {
  const clientKey = String(env.MIDTRANS_CLIENT_KEY || '').trim();
  const serverKey = String(env.MIDTRANS_SERVER_KEY || '').trim();
  const isProduction = String(env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';
  const endpoints = getMidtransEndpoints(isProduction);
  return {
    enabled: Boolean(clientKey && serverKey),
    clientKey,
    isProduction,
    snapJsUrl: endpoints.snapJsUrl,
    usdToIdrRate: settings.usdToIdrRate,
    defaultDpPercentage: settings.defaultDpPercentage,
    brandName: settings.brandName,
    adminWhatsapp: settings.adminWhatsapp,
  };
}

function encodeBasicAuth(serverKey: string): string {
  return `Basic ${btoa(`${serverKey}:`)}`;
}

export async function createMidtransSnapTransaction(
  env: RuntimeEnv,
  booking: BookingRecord
): Promise<{ token: string; redirectUrl: string }> {
  const serverKey = String(env.MIDTRANS_SERVER_KEY || '').trim();
  if (!serverKey) {
    throw new Error('MIDTRANS_SERVER_KEY is not configured');
  }
  const isProduction = String(env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';
  const { snapUrl } = getMidtransEndpoints(isProduction);

  const label = booking.paymentType === 'dp'
    ? `DP ${booking.dpPercentage}% - ${booking.itemTitle}`
    : `Full Payment - ${booking.itemTitle}`;

  const payload = {
    transaction_details: {
      order_id: booking.orderId,
      gross_amount: booking.amountDueIdr,
    },
    item_details: [
      {
        id: booking.itemId.slice(0, 50),
        price: booking.amountDueIdr,
        quantity: 1,
        name: label.slice(0, 50),
      },
    ],
    customer_details: {
      first_name: booking.guestName.slice(0, 50),
      email: booking.guestEmail || undefined,
      phone: booking.guestWhatsapp,
    },
    callbacks: {
      finish: `${SITE_CONFIG.productionDomain}/paket/${encodeURIComponent(booking.itemId)}?order_id=${encodeURIComponent(booking.orderId)}`,
    },
  };

  const response = await fetch(snapUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: encodeBasicAuth(serverKey),
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!response.ok || !data.token || !data.redirect_url) {
    const msg = data.error_messages?.join(', ') || `Midtrans Snap HTTP ${response.status}`;
    throw new Error(msg);
  }

  return { token: data.token, redirectUrl: data.redirect_url };
}

export async function fetchMidtransStatus(
  env: RuntimeEnv,
  orderId: string
): Promise<MidtransStatusPayload> {
  const serverKey = String(env.MIDTRANS_SERVER_KEY || '').trim();
  if (!serverKey) {
    throw new Error('MIDTRANS_SERVER_KEY is not configured');
  }
  const isProduction = String(env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';
  const { statusBaseUrl } = getMidtransEndpoints(isProduction);

  const response = await fetch(`${statusBaseUrl}/${encodeURIComponent(orderId)}/status`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: encodeBasicAuth(serverKey),
    },
  });

  const data = (await response.json().catch(() => ({}))) as MidtransStatusPayload & {
    status_message?: string;
  };

  if (!response.ok || !data.order_id) {
    throw new Error(data.status_message || `Midtrans status HTTP ${response.status}`);
  }

  return data;
}

export async function verifyMidtransSignature(
  payload: MidtransStatusPayload,
  serverKey: string
): Promise<boolean> {
  if (!serverKey || !payload.order_id || !payload.status_code || !payload.gross_amount || !payload.signature_key) {
    return false;
  }
  const raw = `${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`;
  const expected = await sha512Hex(raw);
  return timingSafeEqualStrings(expected.toLowerCase(), String(payload.signature_key).toLowerCase());
}

export function mapMidtransPaymentStatus(
  transactionStatus: string,
  fraudStatus?: string | null
): PaymentStatus {
  const status = String(transactionStatus || '').toLowerCase();
  const fraud = String(fraudStatus || '').toLowerCase();
  if (status === 'settlement') return 'paid';
  if (status === 'capture') {
    if (fraud === 'challenge') return 'pending';
    return 'paid';
  }
  if (status === 'pending') return 'pending';
  if (status === 'expire') return 'expired';
  if (status === 'refund' || status === 'partial_refund') return 'refunded';
  if (status === 'deny' || status === 'cancel' || status === 'failure') return 'failed';
  return 'pending';
}

export function verifyGrossAmountMatches(grossAmountRaw: string, expectedIdr: number): boolean {
  const numeric = Math.round(Number(grossAmountRaw));
  if (!Number.isFinite(numeric)) return false;
  return numeric === Math.round(expectedIdr);
}

function formatIdr(value: number): string {
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

export async function sendBookingEmailsResend(
  env: RuntimeEnv,
  booking: BookingRecord,
  settings: AppSettings
): Promise<boolean> {
  const apiKey = String(env.RESEND_API_KEY || '').trim();
  if (!apiKey) return false;

  const from = String(env.RESEND_FROM || SITE_CONFIG.resendFrom).trim();
  const adminEmail = String(env.ADMIN_EMAIL || SITE_CONFIG.adminNotificationEmail).trim();

  const addonsHtml = booking.addons.length
    ? booking.addons
        .map(
          (a) =>
            `<li>${escapeHtml(a.name)} x${a.quantity} — USD $${a.subtotalUsd.toFixed(2)}</li>`
        )
        .join('')
    : '<li>-</li>';

  const summaryHtml = `
    <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.5; max-width: 600px;">
      <h2 style="color: ${SITE_CONFIG.adminAccentColor}; margin-bottom: 8px;">${escapeHtml(settings.brandName)} — Konfirmasi Booking</h2>
      <p>Order ID: <strong>${escapeHtml(booking.orderId)}</strong></p>
      <p>Status Pembayaran: <strong>${escapeHtml(booking.paymentStatus.toUpperCase())}</strong></p>
      <table style="width:100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Layanan</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;"><strong>${escapeHtml(booking.itemTitle)}</strong></td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Tanggal</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;">${escapeHtml(booking.tourDate)}</td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Nama Tamu</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;">${escapeHtml(booking.guestName)}</td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">WhatsApp</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;">${escapeHtml(booking.guestWhatsapp)}</td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Peserta / Armada</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;">${booking.guestCount} tamu · ${booking.carsCount} mobil</td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Jemput</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;">${escapeHtml(booking.pickupLocation || '-')}</td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Total (USD / IDR)</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;">USD $${booking.totalUsd.toFixed(2)} (${formatIdr(booking.totalIdr)})</td></tr>
        <tr><td style="padding:6px 0; border-bottom:1px solid #e2e8f0;">Dibayar (${booking.paymentType === 'dp' ? `DP ${booking.dpPercentage}%` : 'Lunas'})</td><td style="padding:6px 0; border-bottom:1px solid #e2e8f0; text-align:right;"><strong>${formatIdr(booking.amountDueIdr)}</strong></td></tr>
        <tr><td style="padding:6px 0;">Sisa Pelunasan</td><td style="padding:6px 0; text-align:right;">${formatIdr(booking.remainingBalanceIdr)}</td></tr>
      </table>
      <p style="font-size:13px; margin-bottom:4px;"><strong>Add-on:</strong></p>
      <ul style="font-size:13px; margin-top:0;">${addonsHtml}</ul>
      <p style="font-size:13px;">Catatan: ${escapeHtml(booking.specialNotes || '-')}</p>
      <p style="font-size:12px; color:#64748b; margin-top:20px;">Tim ${escapeHtml(settings.brandName)} · WA ${escapeHtml(settings.adminWhatsapp)}</p>
    </div>
  `;

  const recipients: { to: string[]; subject: string }[] = [];
  if (adminEmail) {
    recipients.push({
      to: [adminEmail],
      subject: `[${booking.orderId}] Booking Baru / Lunas - ${booking.guestName}`,
    });
  }
  if (booking.guestEmail && booking.guestEmail.includes('@')) {
    recipients.push({
      to: [booking.guestEmail],
      subject: `Konfirmasi Booking ${settings.brandName} (${booking.orderId})`,
    });
  }

  let anySuccess = false;
  for (const r of recipients) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from,
          to: r.to,
          subject: r.subject,
          html: summaryHtml,
        }),
      });
      if (res.ok) anySuccess = true;
    } catch {
      // Do not fail payment verification if email delivery encounters a transient error
    }
  }
  return anySuccess;
}
