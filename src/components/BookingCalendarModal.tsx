import React, { useState, useMemo } from 'react';
import { TourPackage, Language } from '../types';
import { COMPANY_INFO } from '../data/packages';
import { useCatalog } from '../context/CatalogContext';
import { sanitizeExternalUrl } from '../shared/siteConfig';
import { getOptimizedCloudinaryUrl } from '../utils/cloudinary';
import {
  Calendar as CalendarIcon,
  Users,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  Plus,
  Minus,
  MessageCircle,
  CreditCard,
  Mail,
  Clock,
  User,
  Phone,
  MapPin,
  FileText,
  Car,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';

interface CompletedBookingReceipt {
  orderId: string;
  paymentStatus: string;
  itemTitle: string;
  tourDate: string;
  guestName: string;
  guestEmail: string;
  guestWhatsapp: string;
  guestCount: number;
  carsCount: number;
  pickupLocation: string;
  addons: { name: string; quantity: number; subtotalUsd: number }[];
  totalUsd: number;
  totalIdr: number;
  paymentType: 'dp' | 'full';
  dpPercentage: number;
  amountDueIdr: number;
  remainingBalanceIdr: number;
}

interface BookingCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  pkg: TourPackage;
  currentLanguage: Language;
}

export const BookingCalendarModal: React.FC<BookingCalendarModalProps> = ({
  isOpen,
  onClose,
  pkg,
  currentLanguage,
}) => {
  const isId = currentLanguage === 'id';

  // Step state: 'date' or 'details'
  const [activeTab, setActiveTab] = useState<'date' | 'details'>('date');

  // Today's date reference
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState<number>(() => today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => today.getMonth()); // 0-indexed

  // Selected Date (default to tomorrow)
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  });

  const { addons, settings } = useCatalog();

  // Guest details state
  const [guestCount, setGuestCount] = useState<number>(2);
  const [guestName, setGuestName] = useState<string>('');
  const [guestEmail, setGuestEmail] = useState<string>('');
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [pickupLocation, setPickupLocation] = useState<string>('Kuta / Seminyak / Legian / Ubud');
  const [specialNotes, setSpecialNotes] = useState<string>('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [paymentType, setPaymentType] = useState<'dp' | 'full'>('dp');
  const [isSubmittingOnline, setIsSubmittingOnline] = useState<boolean>(false);
  const [bookingFeedback, setBookingFeedback] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [completedBooking, setCompletedBooking] = useState<CompletedBookingReceipt | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<boolean>(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(false);

  // Month Names
  const monthNamesId = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const monthNamesEn = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const currentMonthNames = isId ? monthNamesId : monthNamesEn;

  // Weekday Names
  const weekDays = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];
  const weekDaysEn = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const currentWeekDays = isId ? weekDays : weekDaysEn;

  // Calculate days in view month
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay();
    const totalDaysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const days: { dayNumber: number | null; dateObj?: Date; isPast?: boolean; isSelected?: boolean }[] = [];

    // Blank cells before day 1
    for (let i = 0; i < firstDayIndex; i++) {
      days.push({ dayNumber: null });
    }

    // Days in current view month
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    for (let day = 1; day <= totalDaysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      const isPast = d < startOfToday;
      const isSelected =
        selectedDate &&
        selectedDate.getDate() === day &&
        selectedDate.getMonth() === viewMonth &&
        selectedDate.getFullYear() === viewYear;

      days.push({
        dayNumber: day,
        dateObj: d,
        isPast,
        isSelected,
      });
    }

    return days;
  }, [viewYear, viewMonth, selectedDate, today]);

  // Month Navigation
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  // Car Count Calculation (up to 5 guests per private car)
  const carsNeeded = useMemo(() => {
    return Math.max(1, Math.ceil(guestCount / 5));
  }, [guestCount]);

  const addonsTotalUsd = useMemo(() => {
    let sum = 0;
    for (const id of selectedAddonIds) {
      const addon = addons.find((a) => a.id === id);
      if (!addon) continue;
      const qty =
        addon.pricingUnit === 'per_guest'
          ? guestCount
          : addon.pricingUnit === 'per_car'
            ? carsNeeded
            : 1;
      sum += addon.priceUsd * qty;
    }
    return Math.round(sum * 100) / 100;
  }, [addons, selectedAddonIds, guestCount, carsNeeded]);

  const totalUsdPrice = useMemo(() => {
    return Math.round((pkg.price * carsNeeded + addonsTotalUsd) * 100) / 100;
  }, [pkg.price, carsNeeded, addonsTotalUsd]);

  const totalIdrEstimate = useMemo(() => {
    return Math.round(totalUsdPrice * settings.usdToIdrRate);
  }, [totalUsdPrice, settings.usdToIdrRate]);

  const amountDueIdrEstimate = useMemo(() => {
    if (paymentType === 'full') return totalIdrEstimate;
    return Math.max(1000, Math.round((totalIdrEstimate * settings.defaultDpPercentage) / 100));
  }, [paymentType, totalIdrEstimate, settings.defaultDpPercentage]);

  // Formatted Date String
  const formattedStartingDate = useMemo(() => {
    if (!selectedDate) return '-';
    return selectedDate.toLocaleDateString(isId ? 'id-ID' : 'en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }, [selectedDate, isId]);

  // Submit to WhatsApp
  const handleFinalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!guestName.trim()) {
      setErrorMessage(isId ? 'Mohon masukkan Nama Lengkap Pemesan.' : 'Please enter your full name.');
      setActiveTab('details');
      return;
    }

    if (!whatsappNumber.trim()) {
      setErrorMessage(isId ? 'Mohon masukkan Nomor WhatsApp.' : 'Please enter your WhatsApp number.');
      setActiveTab('details');
      return;
    }

    const fullFormattedDate = selectedDate.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const packageTitle = pkg.titleEn || pkg.title;
    const packageDuration = pkg.durationEn || pkg.duration;

    const waText = encodeURIComponent(
      `*BALI TOUR RESERVATION - GEDEBALITRIP*\n\n` +
      `📌 *Package:* ${packageTitle}\n` +
      `⏱️ *Duration:* ${packageDuration}\n` +
      `📅 *Tour Date:* ${fullFormattedDate}\n` +
      `👤 *Lead Guest Name:* ${guestName}\n` +
      `📱 *WhatsApp:* ${whatsappNumber}\n` +
      `👥 *Number of Guests:* ${guestCount} Person(s) (${carsNeeded} Private AC Car${carsNeeded > 1 ? 's' : ''})\n` +
      `📍 *Pickup Location / Hotel:* ${pickupLocation}\n` +
      `💰 *Estimated Total:* USD $${totalUsdPrice} (${carsNeeded} private car${carsNeeded > 1 ? 's' : ''} up to 10 hours)\n` +
      (specialNotes ? `📝 *Special Requests:* ${specialNotes}\n\n` : `\n`) +
      `Please check driver availability and confirm this reservation. Thank you!`
    );

    window.open(`https://wa.me/${settings.adminWhatsapp || COMPANY_INFO.whatsapp}?text=${waText}`, '_blank');
  };

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const loadSnapScript = (snapJsUrl: string, clientKey: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      const w = window as unknown as { snap?: { pay: (token: string, callbacks: Record<string, () => void>) => void } };
      if (w.snap) {
        resolve();
        return;
      }
      const existing = document.querySelector('script[data-midtrans-snap="true"]');
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Gagal memuat Midtrans Snap.')));
        return;
      }
      const script = document.createElement('script');
      script.src = snapJsUrl;
      script.setAttribute('data-client-key', clientKey);
      script.setAttribute('data-midtrans-snap', 'true');
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Gagal memuat Midtrans Snap.'));
      document.head.appendChild(script);
    });
  };

  const handleOnlineBookingSubmit = async () => {
    setErrorMessage('');
    setBookingFeedback('');

    if (!guestName.trim() || !whatsappNumber.trim()) {
      setErrorMessage(
        isId
          ? 'Mohon isi Nama Lengkap dan Nomor WhatsApp terlebih dahulu.'
          : 'Please enter your Full Name and WhatsApp Number first.'
      );
      setActiveTab('details');
      return;
    }

    setIsSubmittingOnline(true);
    try {
      const y = selectedDate.getFullYear();
      const m = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const d = String(selectedDate.getDate()).padStart(2, '0');
      const res = await fetch('/api/bookings/create-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemType: 'tour',
          itemId: pkg.id,
          tourDate: `${y}-${m}-${d}`,
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim(),
          guestWhatsapp: whatsappNumber.trim(),
          guestCount,
          pickupLocation: pickupLocation.trim(),
          specialNotes: specialNotes.trim(),
          paymentType,
          addonIds: selectedAddonIds,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        orderId?: string;
        booking?: CompletedBookingReceipt;
        midtransEnabled?: boolean;
        snapToken?: string | null;
        redirectUrl?: string | null;
        snapJsUrl?: string;
        clientKey?: string;
        error?: string;
      };
      if (!res.ok || !data.orderId) {
        setErrorMessage(data.error || (isId ? 'Gagal membuat pesanan online.' : 'Failed to create online booking.'));
        return;
      }

      const baseReceipt: CompletedBookingReceipt = data.booking || {
        orderId: data.orderId,
        paymentStatus: 'pending',
        itemTitle: pkg.titleEn || pkg.title,
        tourDate: `${y}-${m}-${d}`,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim(),
        guestWhatsapp: whatsappNumber.trim(),
        guestCount,
        carsCount: carsNeeded,
        pickupLocation: pickupLocation.trim(),
        addons: [],
        totalUsd: totalUsdPrice,
        totalIdr: totalIdrEstimate,
        paymentType,
        dpPercentage: paymentType === 'full' ? 100 : settings.defaultDpPercentage,
        amountDueIdr: amountDueIdrEstimate,
        remainingBalanceIdr: Math.max(0, totalIdrEstimate - amountDueIdrEstimate),
      };

      if (data.midtransEnabled && data.snapToken && data.snapJsUrl && data.clientKey) {
        const orderId = data.orderId;
        const safeRedirect = sanitizeExternalUrl(data.redirectUrl);
        try {
          await loadSnapScript(data.snapJsUrl, data.clientKey);
          const w = window as unknown as {
            snap?: { pay: (token: string, callbacks: Record<string, () => void>) => void };
          };
          if (w.snap) {
            w.snap.pay(data.snapToken, {
              onSuccess: () => {
                void (async () => {
                  try {
                    const verifyRes = await fetch('/api/bookings/verify-status', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ orderId }),
                    });
                    const vData = (await verifyRes.json().catch(() => ({}))) as { paymentStatus?: string };
                    setCompletedBooking({
                      ...baseReceipt,
                      paymentStatus: vData.paymentStatus || 'paid',
                    });
                  } catch {
                    setCompletedBooking({
                      ...baseReceipt,
                      paymentStatus: 'paid',
                    });
                  }
                })();
              },
              onPending: () => {
                setCompletedBooking({
                  ...baseReceipt,
                  paymentStatus: 'pending',
                });
              },
              onError: () => {
                setErrorMessage(
                  isId ? 'Terjadi kendala saat pembayaran Midtrans.' : 'Payment error occurred.'
                );
              },
            });
            return;
          }
        } catch (snapErr) {
          if (safeRedirect) {
            window.location.assign(safeRedirect);
            return;
          }
          setErrorMessage(
            snapErr instanceof Error
              ? snapErr.message
              : isId
                ? 'Gagal memuat popup Midtrans Snap.'
                : 'Failed to load Midtrans Snap popup.'
          );
          return;
        }
        if (safeRedirect) {
          window.location.assign(safeRedirect);
          return;
        }
      }

      setCompletedBooking({
        ...baseReceipt,
        paymentStatus: 'pending',
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : isId
            ? 'Tidak dapat terhubung ke server booking.'
            : 'Could not reach booking server.'
      );
    } finally {
      setIsSubmittingOnline(false);
    }
  };

  const handleCopyOrderId = async () => {
    if (!completedBooking) return;
    try {
      await navigator.clipboard.writeText(completedBooking.orderId);
      setCopiedOrderId(true);
      setTimeout(() => setCopiedOrderId(false), 2000);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleCheckReceiptStatus = async () => {
    if (!completedBooking) return;
    setIsCheckingStatus(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/bookings/verify-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: completedBooking.orderId }),
      });
      const data = (await res.json().catch(() => ({}))) as { paymentStatus?: string; error?: string };
      if (!res.ok) {
        setErrorMessage(data.error || (isId ? 'Gagal memeriksa status pembayaran.' : 'Failed to check payment status.'));
        return;
      }
      setCompletedBooking({
        ...completedBooking,
        paymentStatus: data.paymentStatus || completedBooking.paymentStatus,
      });
    } catch {
      setErrorMessage(isId ? 'Gagal terhubung ke server.' : 'Could not reach server.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleResetBooking = () => {
    setCompletedBooking(null);
    setCopiedOrderId(false);
    setErrorMessage('');
    setBookingFeedback('');
    setActiveTab('date');
  };

  const handleReceiptWhatsApp = () => {
    if (!completedBooking) return;
    const statusLabel = completedBooking.paymentStatus.toUpperCase();
    const waText = encodeURIComponent(
      `*BOOKING CONFIRMATION - ${(settings.brandName || 'UBUDTRIP').toUpperCase()}*\n\n` +
        `Order ID: ${completedBooking.orderId}\n` +
        `Status: ${statusLabel}\n` +
        `Package: ${completedBooking.itemTitle}\n` +
        `Date: ${completedBooking.tourDate}\n` +
        `Guest: ${completedBooking.guestName}\n` +
        `Guests: ${completedBooking.guestCount} (${completedBooking.carsCount} car)\n` +
        `Pickup: ${completedBooking.pickupLocation || '-'}\n` +
        `Amount (${completedBooking.paymentType === 'dp' ? `DP ${completedBooking.dpPercentage}%` : 'Full'}): Rp ${Math.round(completedBooking.amountDueIdr).toLocaleString('id-ID')}\n` +
        `Remaining: Rp ${Math.round(completedBooking.remainingBalanceIdr).toLocaleString('id-ID')}\n\n` +
        `Halo admin, mohon konfirmasi jadwal driver untuk order saya. Terima kasih!`
    );
    window.open(`https://wa.me/${settings.adminWhatsapp || COMPANY_INFO.whatsapp}?text=${waText}`, '_blank');
  };

  if (!isOpen) return null;

  return (
    <div
      id="booking-modal-overlay"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        id="booking-modal-window"
        className="bg-white rounded-t-3xl sm:rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl relative border border-neutral-200 flex flex-col md:flex-row h-[92vh] sm:h-[650px] sm:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {completedBooking ? (
          <div className="flex-1 flex flex-col h-full bg-white overflow-hidden min-h-0">
            {/* Receipt Header */}
            <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/80 shrink-0">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                  {completedBooking.paymentStatus === 'paid'
                    ? isId
                      ? 'Bukti Reservasi Resmi'
                      : 'Official Booking Receipt'
                    : isId
                      ? 'Pesanan Tercatat'
                      : 'Order Saved'}
                </span>
                <h2 className="text-base sm:text-lg font-extrabold text-neutral-900">
                  {completedBooking.itemTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-neutral-200/80 hover:bg-neutral-300 text-neutral-700 flex items-center justify-center transition cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Receipt Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-8">
              <div className="max-w-xl mx-auto space-y-5">
                <div className="text-center space-y-2">
                  <div
                    className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
                      completedBooking.paymentStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {completedBooking.paymentStatus === 'paid' ? (
                      <CheckCircle2 className="w-8 h-8" />
                    ) : (
                      <Clock className="w-8 h-8" />
                    )}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-neutral-900">
                    {completedBooking.paymentStatus === 'paid'
                      ? isId
                        ? 'Booking Dikonfirmasi!'
                        : 'Booking Confirmed!'
                      : isId
                        ? 'Menunggu Pembayaran'
                        : 'Awaiting Payment'}
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 max-w-md mx-auto">
                    {completedBooking.paymentStatus === 'paid'
                      ? isId
                        ? completedBooking.guestEmail
                          ? `Pembayaran Anda sudah terverifikasi. Bukti reservasi telah dikirim ke ${completedBooking.guestEmail}.`
                          : 'Pembayaran Anda sudah terverifikasi. Simpan Order ID berikut sebagai bukti reservasi.'
                        : completedBooking.guestEmail
                          ? `Your payment has been verified. A confirmation receipt has been sent to ${completedBooking.guestEmail}.`
                          : 'Your payment has been verified. Please save your Order ID below.'
                      : isId
                        ? 'Pesanan Anda sudah tercatat. Setelah melakukan pembayaran, tekan "Cek Status Pembayaran" untuk memperbarui bukti.'
                        : 'Your order is saved. Once payment is completed, tap "Check Payment Status" to update your receipt.'}
                  </p>
                </div>

                {/* Order ID Copy Bar */}
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-neutral-100 border border-neutral-200">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 block">
                      Order ID
                    </span>
                    <span className="font-mono text-sm sm:text-base font-extrabold text-neutral-900 tabular-nums">
                      {completedBooking.orderId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyOrderId()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-neutral-300 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 transition cursor-pointer shrink-0"
                  >
                    {copiedOrderId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedOrderId ? (isId ? 'Tersalin' : 'Copied') : isId ? 'Salin' : 'Copy'}</span>
                  </button>
                </div>

                {/* Structured Receipt Details */}
                <dl className="divide-y divide-neutral-100 border border-neutral-200 rounded-2xl px-4 text-xs sm:text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">{isId ? 'Status Pembayaran' : 'Payment Status'}</dt>
                    <dd
                      className={`font-bold uppercase ${
                        completedBooking.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {completedBooking.paymentStatus}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">{isId ? 'Tanggal Tour' : 'Tour Date'}</dt>
                    <dd className="font-semibold font-mono text-neutral-900">{completedBooking.tourDate}</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">{isId ? 'Nama Pemesan' : 'Lead Guest'}</dt>
                    <dd className="font-semibold text-neutral-900 text-right">{completedBooking.guestName}</dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">{isId ? 'Peserta / Armada' : 'Guests / Cars'}</dt>
                    <dd className="font-semibold text-neutral-900">
                      {completedBooking.guestCount} {isId ? 'Tamu' : 'Guests'} · {completedBooking.carsCount} {isId ? 'Mobil' : 'Car'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">{isId ? 'Lokasi Jemput' : 'Pickup Location'}</dt>
                    <dd className="font-medium text-neutral-900 text-right">{completedBooking.pickupLocation || '-'}</dd>
                  </div>
                  {completedBooking.addons.length > 0 && (
                    <div className="py-2.5 flex items-start justify-between gap-3">
                      <dt className="text-neutral-500">Add-ons</dt>
                      <dd className="text-right text-neutral-800 space-y-0.5">
                        {completedBooking.addons.map((a, idx) => (
                          <div key={idx}>
                            {a.name} ×{a.quantity} (${a.subtotalUsd})
                          </div>
                        ))}
                      </dd>
                    </div>
                  )}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">
                      {completedBooking.paymentStatus === 'paid'
                        ? isId
                          ? 'Sudah Dibayar'
                          : 'Paid Now'
                        : isId
                          ? 'Tagihan Saat Ini'
                          : 'Amount Due'}{' '}
                      ({completedBooking.paymentType === 'dp' ? `DP ${completedBooking.dpPercentage}%` : '100%'})
                    </dt>
                    <dd className="font-extrabold font-mono text-neutral-900 tabular-nums">
                      Rp {Math.round(completedBooking.amountDueIdr).toLocaleString('id-ID')}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-neutral-500">{isId ? 'Sisa Pelunasan (Hari Tour)' : 'Remaining Balance'}</dt>
                    <dd className="font-semibold font-mono text-neutral-700 tabular-nums">
                      Rp {Math.round(completedBooking.remainingBalanceIdr).toLocaleString('id-ID')}
                    </dd>
                  </div>
                </dl>

                {errorMessage && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                    {errorMessage}
                  </div>
                )}
              </div>
            </div>

            {/* Receipt Action Bar */}
            <div className="p-4 sm:p-5 border-t border-neutral-200 bg-neutral-50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetBooking}
                  className="px-4 py-2.5 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 transition cursor-pointer"
                >
                  {isId ? 'Booking Baru' : 'New Booking'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-100 transition cursor-pointer"
                >
                  {isId ? 'Tutup' : 'Close'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                {completedBooking.paymentStatus !== 'paid' && (
                  <button
                    type="button"
                    disabled={isCheckingStatus}
                    onClick={() => void handleCheckReceiptStatus()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                    <span>{isId ? 'Cek Status' : 'Check Status'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReceiptWhatsApp}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{isId ? 'Kirim Bukti ke WhatsApp' : 'Send Receipt via WhatsApp'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
        <>
        {/* MODAL MAIN CONTENT (Form & Calendar) - Takes 100% space on mobile */}
        <div className="flex-1 flex flex-col h-full bg-white overflow-hidden min-h-0">
          {/* Top Bar with Title & Close Button */}
          <div className="p-4 sm:p-5 pb-3 border-b border-neutral-100 flex items-center justify-between gap-3 shrink-0 bg-neutral-50/80">
            <div>
              <span className="text-[10px] sm:text-xs font-bold text-amber-600 uppercase tracking-wider block">
                {isId ? 'Reservasi Private Tour' : 'Private Tour Booking'}
              </span>
              <h2 className="text-base sm:text-xl font-extrabold text-neutral-900 leading-tight">
                {isId ? pkg.title : pkg.titleEn}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-neutral-200/80 hover:bg-neutral-300 text-neutral-700 flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          {/* Stepper Tabs */}
          <div className="flex border-b border-neutral-200 px-3 sm:px-6 bg-white shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('date')}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 py-3 text-xs sm:text-sm font-bold border-b-2 transition cursor-pointer ${
                activeTab === 'date'
                  ? 'border-amber-500 text-amber-600 bg-amber-50/40'
                  : 'border-transparent text-neutral-400 hover:text-neutral-700'
              }`}
            >
              <CalendarIcon className="w-4 h-4 shrink-0" />
              <span>1. {isId ? 'Tanggal & Waktu' : 'Date & Time'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`flex-1 flex items-center justify-center gap-1.5 sm:gap-2 py-3 text-xs sm:text-sm font-bold border-b-2 transition cursor-pointer ${
                activeTab === 'details'
                  ? 'border-amber-500 text-amber-600 bg-amber-50/40'
                  : 'border-transparent text-neutral-400 hover:text-neutral-700'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>2. {isId ? 'Data Peserta' : 'Guest Details'}</span>
            </button>
          </div>

          {/* Scrollable Form Content (Large & Spacious) */}
          <div className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 space-y-4">

            {/* TAB 1: DATE & CALENDAR SELECTION */}
            {activeTab === 'date' && (
              <div className="space-y-4 max-w-xl mx-auto">
                {/* Month / Year Selectors */}
                <div className="flex items-center justify-between bg-neutral-50 p-2.5 sm:p-3 rounded-2xl border border-neutral-200">
                  <div className="flex items-center gap-2">
                    <select
                      value={viewMonth}
                      onChange={(e) => setViewMonth(Number(e.target.value))}
                      className="bg-white border border-neutral-300 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-neutral-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
                    >
                      {currentMonthNames.map((name, idx) => (
                        <option key={idx} value={idx}>
                          {name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={viewYear}
                      onChange={(e) => setViewYear(Number(e.target.value))}
                      className="bg-white border border-neutral-300 rounded-xl px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-bold text-neutral-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
                    >
                      {[today.getFullYear(), today.getFullYear() + 1].map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="w-8 h-8 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-100 flex items-center justify-center text-neutral-700 transition cursor-pointer shadow-xs"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="w-8 h-8 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-100 flex items-center justify-center text-neutral-700 transition cursor-pointer shadow-xs"
                      aria-label="Next month"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Calendar Grid (Clean, spacious, full width) */}
                <div className="border border-neutral-200 rounded-2xl p-3 sm:p-5 bg-white shadow-xs">
                  <div className="grid grid-cols-7 text-center mb-2">
                    {currentWeekDays.map((day, idx) => (
                      <div
                        key={idx}
                        className={`text-xs font-bold py-1 ${
                          idx === 0 ? 'text-rose-600' : 'text-neutral-500'
                        }`}
                      >
                        {day}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center">
                    {calendarDays.map((cell, index) => {
                      if (cell.dayNumber === null) {
                        return <div key={index} className="h-10 sm:h-11" />;
                      }

                      if (cell.isPast) {
                        return (
                          <div
                            key={index}
                            className="h-10 sm:h-11 flex items-center justify-center text-neutral-300 cursor-not-allowed select-none text-xs sm:text-sm font-medium"
                          >
                            {cell.dayNumber}
                          </div>
                        );
                      }

                      if (cell.isSelected) {
                        return (
                          <div
                            key={index}
                            className="h-10 sm:h-11 flex items-center justify-center cursor-pointer"
                          >
                            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500 text-neutral-950 font-extrabold flex items-center justify-center shadow-md scale-105 transition-all text-xs sm:text-sm">
                              {cell.dayNumber}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={index}
                          onClick={() => cell.dateObj && setSelectedDate(cell.dateObj)}
                          className="h-10 sm:h-11 flex items-center justify-center text-neutral-700 hover:text-amber-700 font-medium cursor-pointer transition-colors"
                        >
                          <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center hover:bg-amber-100 text-xs sm:text-sm">
                            {cell.dayNumber}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Selected Date & Quick Info Banner */}
                <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-neutral-700">
                      {isId ? 'Tanggal:' : 'Date:'}{' '}
                      <strong className="text-neutral-900">{formattedStartingDate}</strong>
                    </span>
                  </div>
                  <span className="text-[11px] sm:text-xs font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-lg border border-emerald-300/60">
                    {isId ? '✓ Tersedia' : '✓ Available'}
                  </span>
                </div>
              </div>
            )}

            {/* TAB 2: GUESTS & CONTACT DETAILS */}
            {activeTab === 'details' && (
              <div className="space-y-4 max-w-xl mx-auto">
                {/* Single Guest Counter */}
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-neutral-900">
                      {isId ? 'Jumlah Orang / Peserta' : 'Number of Guests'}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {isId ? 'Kapasitas s.d 5 orang per 1 mobil privat' : 'Capacity up to 5 persons per 1 private car'}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setGuestCount((prev) => Math.max(1, prev - 1))}
                      className="w-10 h-10 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 font-bold flex items-center justify-center transition cursor-pointer shadow-xs disabled:opacity-40"
                      disabled={guestCount <= 1}
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-8 text-center text-base sm:text-lg font-extrabold text-neutral-900">
                      {guestCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setGuestCount((prev) => Math.min(30, prev + 1))}
                      className="w-10 h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold flex items-center justify-center transition cursor-pointer shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Input: Nama Pemesan */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-amber-600" />
                    <span>{isId ? 'Nama Lengkap Pemesan *' : 'Full Name *'}</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder={isId ? 'Contoh: Budi Pratama / Sarah' : 'e.g. John Doe / Sarah'}
                    className="w-full px-3.5 py-3 rounded-xl border border-neutral-300 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500 bg-white shadow-xs"
                  />
                </div>

                {/* Input: Nomor WhatsApp */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{isId ? 'Nomor WhatsApp *' : 'WhatsApp Number *'}</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder={isId ? 'Contoh: 081234567890 atau +62812...' : 'e.g. +62 812... / +61 4...'}
                    className="w-full px-3.5 py-3 rounded-xl border border-neutral-300 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500 bg-white shadow-xs"
                  />
                </div>

                {/* Input: Lokasi Penjemputan */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-600" />
                    <span>{isId ? 'Area / Hotel Penjemputan' : 'Pickup Hotel / Area'}</span>
                  </label>
                  <input
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder="Contoh: Hotel Kuta / Villa di Ubud / Canggu / Bandara DPS"
                    className="w-full px-3.5 py-3 rounded-xl border border-neutral-300 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500 bg-white shadow-xs"
                  />
                </div>

                {/* Input: Email (opsional untuk konfirmasi booking) */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-sky-600" />
                    <span>{isId ? 'Email Konfirmasi (Opsional)' : 'Confirmation Email (Optional)'}</span>
                  </label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-3 rounded-xl border border-neutral-300 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500 bg-white shadow-xs"
                  />
                </div>

                {/* Add-ons from live catalog */}
                {addons.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-neutral-700">
                      {isId ? 'Add-on Opsional' : 'Optional Add-ons'}
                    </span>
                    <div className="space-y-1.5">
                      {addons.map((addon) => {
                        const checked = selectedAddonIds.includes(addon.id);
                        return (
                          <label
                            key={addon.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-neutral-200 bg-neutral-50 cursor-pointer text-xs"
                          >
                            <span className="flex items-center gap-2 text-neutral-800 font-medium">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAddon(addon.id)}
                                className="rounded border-neutral-300"
                              />
                              <span>{isId ? addon.name : addon.nameEn}</span>
                            </span>
                            <span className="font-semibold text-neutral-700 tabular-nums">
                              +${addon.priceUsd}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Pilihan DP / Full Payment */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPaymentType('dp')}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      paymentType === 'dp'
                        ? 'bg-sky-50 border-sky-600 text-sky-900'
                        : 'bg-white border-neutral-200 text-neutral-600'
                    }`}
                  >
                    DP {settings.defaultDpPercentage}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentType('full')}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      paymentType === 'full'
                        ? 'bg-sky-50 border-sky-600 text-sky-900'
                        : 'bg-white border-neutral-200 text-neutral-600'
                    }`}
                  >
                    {isId ? 'Bayar Lunas (100%)' : 'Full Payment (100%)'}
                  </button>
                </div>

                {/* Input: Catatan Khusus */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 mb-1 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-neutral-500" />
                    <span>{isId ? 'Catatan Khusus (Opsional)' : 'Special Requests (Optional)'}</span>
                  </label>
                  <textarea
                    rows={2}
                    value={specialNotes}
                    onChange={(e) => setSpecialNotes(e.target.value)}
                    placeholder={
                      isId
                        ? 'Contoh: Request jam jemput 08:30 atau baby car seat'
                        : 'e.g., Request pickup at 08:30 AM or baby seat'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500 bg-white resize-none shadow-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bottom Action Footer (Alerts on all screens; action buttons mobile-only to avoid duplicates on desktop) */}
          <div
            className={`p-3.5 sm:p-5 border-t border-neutral-200 bg-neutral-50 shrink-0 space-y-2.5 ${
              !errorMessage && !bookingFeedback ? 'md:hidden' : ''
            }`}
          >
            {errorMessage && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {errorMessage}
              </div>
            )}
            {bookingFeedback && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                {bookingFeedback}
              </div>
            )}
            {/* Mobile-only compact price row */}
            <div className="flex md:hidden items-center justify-between px-1 text-xs">
              <div className="flex items-center gap-1.5 text-neutral-600">
                <Car className="w-4 h-4 text-emerald-600" />
                <span>{guestCount} org ({carsNeeded} mobil AC)</span>
              </div>
              <div className="text-right">
                <strong className="text-sm text-neutral-900 font-extrabold block">USD ${totalUsdPrice}</strong>
                <span className="text-[10px] text-neutral-500">
                  {paymentType === 'dp' ? `DP ${settings.defaultDpPercentage}%` : 'Full'}: Rp {amountDueIdrEstimate.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            {activeTab === 'date' ? (
              <button
                type="button"
                onClick={() => setActiveTab('details')}
                className="md:hidden w-full bg-amber-500 hover:bg-amber-400 active:scale-98 text-neutral-950 font-bold py-3.5 px-5 rounded-2xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                <span>{isId ? 'Lanjut: Data Peserta & Kontak ⟶' : 'Continue to Guest Details ⟶'}</span>
              </button>
            ) : (
              <div className="flex md:hidden items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('date')}
                  className="px-3 py-3.5 rounded-2xl border border-neutral-300 bg-white text-neutral-700 font-semibold text-xs hover:bg-neutral-100 transition cursor-pointer shrink-0"
                >
                  {isId ? '⟵' : '⟵'}
                </button>
                <button
                  type="button"
                  disabled={isSubmittingOnline}
                  onClick={() => void handleOnlineBookingSubmit()}
                  className="flex-1 bg-sky-700 hover:bg-sky-800 active:scale-98 text-white font-bold py-3.5 px-3 rounded-2xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md disabled:opacity-60"
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>{isSubmittingOnline ? '...' : isId ? 'Bayar Online' : 'Pay Online'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold py-3.5 px-3 rounded-2xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{isId ? 'WhatsApp' : 'WhatsApp'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP-ONLY RIGHT SIDEBAR SUMMARY (Hidden on mobile to give 100% space to form & calendar) */}
        <div className="hidden md:flex md:w-[320px] lg:w-[340px] bg-neutral-900 text-white p-5 sm:p-6 border-l border-neutral-800 flex-col justify-between shrink-0">
          <div className="space-y-3.5">
            <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
              {isId ? 'Ringkasan Pesanan' : 'Booking Summary'}
            </span>

            {/* Thumbnail Image */}
            <div className="rounded-2xl overflow-hidden h-28 w-full border border-white/10">
              <img
                src={getOptimizedCloudinaryUrl(pkg.image, { width: 400 })}
                alt={pkg.title}
                width="300"
                height="112"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>

            {/* Key Summary Line Items */}
            <div className="space-y-2 text-xs text-neutral-300 bg-white/5 p-3.5 rounded-2xl border border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">{isId ? 'Tanggal:' : 'Date:'}</span>
                <span className="font-bold text-amber-300">{formattedStartingDate}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">{isId ? 'Peserta:' : 'Guests:'}</span>
                <span className="font-semibold text-white">{guestCount} {isId ? 'Orang' : 'Guests'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">{isId ? 'Mobil Privat:' : 'Private Car:'}</span>
                <span className="font-semibold text-white">{carsNeeded} {isId ? 'Mobil AC' : 'Car'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">{isId ? 'Durasi:' : 'Duration:'}</span>
                <span className="font-semibold text-white">{isId ? pkg.duration : pkg.durationEn}</span>
              </div>
            </div>

            {/* Inclusions */}
            <div className="p-3 bg-emerald-950/60 rounded-2xl border border-emerald-500/30 text-[11px] text-emerald-300 space-y-1">
              <div className="font-bold text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Private AC Car, Driver & BBM</span>
              </div>
              <p className="text-emerald-400/90 text-[10px]">
                Hotel/villa pick-up & drop-off included.
              </p>
            </div>
          </div>

          {/* Total Price Section */}
          <div className="pt-3 border-t border-white/10 mt-3">
            <span className="text-[11px] text-neutral-400 block">
              {isId ? 'Total Biaya' : 'Total Rate'}
            </span>
            <div className="text-2xl font-extrabold text-amber-400">
              USD ${totalUsdPrice}
            </div>
            <p className="text-[11px] text-neutral-300 mt-0.5 tabular-nums">
              {isId ? 'Estimasi tagihan' : 'Due now'} ({paymentType === 'dp' ? `DP ${settings.defaultDpPercentage}%` : '100%'}):{' '}
              <strong className="text-white">Rp {amountDueIdrEstimate.toLocaleString('id-ID')}</strong>
            </p>
            <p className="text-[10px] text-neutral-400 mt-0.5">
              {isId ? `(${carsNeeded} mobil s.d 10 jam · Rp ${totalIdrEstimate.toLocaleString('id-ID')})` : `(${carsNeeded} car up to 10 hrs · Rp ${totalIdrEstimate.toLocaleString('id-ID')})`}
            </p>

            {/* Desktop Sidebar Action Buttons */}
            {activeTab === 'date' ? (
              <button
                type="button"
                onClick={() => setActiveTab('details')}
                className="w-full mt-3.5 bg-amber-500 hover:bg-amber-400 active:scale-98 text-neutral-950 font-bold py-3 px-4 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                <span>{isId ? 'Lanjut ke Data ⟶' : 'Continue ⟶'}</span>
              </button>
            ) : (
              <div className="mt-3.5 space-y-2">
                <button
                  type="button"
                  disabled={isSubmittingOnline}
                  onClick={() => void handleOnlineBookingSubmit()}
                  className="w-full bg-sky-700 hover:bg-sky-600 active:scale-98 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>{isSubmittingOnline ? '...' : isId ? 'Bayar Online (Midtrans)' : 'Pay Online (Midtrans)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>{isId ? 'Konfirmasi ke WhatsApp' : 'Confirm via WhatsApp'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};
