import React, { useEffect, useState } from 'react';
import { Check, Database } from 'lucide-react';
import { AppSettings, DbMode } from '../../shared/types';

interface IntegrationsInfo {
  midtransConfigured: boolean;
  midtransProduction: boolean;
  resendConfigured: boolean;
  envAdminPasswordActive: boolean;
}

export const AdminSettingsTab: React.FC<{
  settings: AppSettings;
  dbMode: DbMode;
  integrations: IntegrationsInfo;
  apiFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onSaved: (updated: AppSettings) => Promise<void>;
}> = ({ settings, dbMode, integrations, apiFetch, onSaved }) => {
  const [brandName, setBrandName] = useState(settings.brandName);
  const [usdToIdrRate, setUsdToIdrRate] = useState(String(settings.usdToIdrRate));
  const [defaultDpPercentage, setDefaultDpPercentage] = useState(String(settings.defaultDpPercentage));
  const [adminWhatsapp, setAdminWhatsapp] = useState(settings.adminWhatsapp);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setBrandName(settings.brandName);
    setUsdToIdrRate(String(settings.usdToIdrRate));
    setDefaultDpPercentage(String(settings.defaultDpPercentage));
    setAdminWhatsapp(settings.adminWhatsapp);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          brandName,
          usdToIdrRate: Number(usdToIdrRate),
          defaultDpPercentage: Number(defaultDpPercentage),
          adminWhatsapp,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { settings?: AppSettings; error?: string };
      if (!res.ok || !data.settings) {
        setError(data.error || 'Gagal menyimpan pengaturan.');
        return;
      }
      setMessage('Pengaturan disimpan dan langsung aktif untuk perhitungan pembayaran.');
      await onSaved(data.settings);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Pengaturan Sistem</h2>
        <p className="text-xs text-slate-500">
          Nilai kurs & persentase DP dipakai langsung oleh server saat membuat transaksi Midtrans.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
        {message && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
            {message}
          </div>
        )}
        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-slate-700 font-medium mb-1">Nama Brand</label>
          <input
            required
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-700 font-medium mb-1">Kurs USD ke IDR</label>
            <input
              type="number"
              min={1000}
              max={100000}
              required
              value={usdToIdrRate}
              onChange={(e) => setUsdToIdrRate(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600"
            />
          </div>
          <div>
            <label className="block text-slate-700 font-medium mb-1">Persentase DP Default (%)</label>
            <input
              type="number"
              min={1}
              max={100}
              required
              value={defaultDpPercentage}
              onChange={(e) => setDefaultDpPercentage(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-700 font-medium mb-1">Nomor WhatsApp Operasional</label>
          <input
            required
            value={adminWhatsapp}
            onChange={(e) => setAdminWhatsapp(e.target.value)}
            placeholder="6289682788430"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600"
          />
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: '#0369a1' }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Database className="w-4 h-4 text-slate-500" />
          <span>Mode Penyimpanan & Integrasi Runtime</span>
        </div>
        <dl className="divide-y divide-slate-100">
          <div className="py-2 flex items-center justify-between">
            <dt className="text-slate-600">Mode Database</dt>
            <dd className="font-mono font-medium text-slate-900">
              {dbMode === 'd1' ? 'd1 (Cloudflare D1 aktif)' : 'memory (Fallback dev lokal)'}
            </dd>
          </div>
          <div className="py-2 flex items-center justify-between">
            <dt className="text-slate-600">Midtrans Snap</dt>
            <dd className="font-medium text-slate-900">
              {integrations.midtransConfigured
                ? integrations.midtransProduction
                  ? 'Aktif (Production)'
                  : 'Aktif (Sandbox)'
                : 'Belum dikonfigurasi (set MIDTRANS_SERVER_KEY)'}
            </dd>
          </div>
          <div className="py-2 flex items-center justify-between">
            <dt className="text-slate-600">Resend Email</dt>
            <dd className="font-medium text-slate-900">
              {integrations.resendConfigured ? 'Aktif' : 'Belum dikonfigurasi (set RESEND_API_KEY)'}
            </dd>
          </div>
          <div className="py-2 flex items-center justify-between">
            <dt className="text-slate-600">Kunci Admin Environment</dt>
            <dd className="font-medium text-slate-900">
              {integrations.envAdminPasswordActive ? 'Aktif (ADMIN_PASSWORD mengunci setup)' : 'Menggunakan akun DB'}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
};
