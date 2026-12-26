import React, { useState } from 'react';
import { Plus, Pencil, Trash2, X, Image as ImageIcon, Check, AlertCircle } from 'lucide-react';
import { sanitizeExternalUrl } from '../../shared/siteConfig';
import { CatalogAddon, CatalogTour, CatalogVehicle } from '../../shared/types';

interface AdminFetchFn {
  (url: string, options?: RequestInit): Promise<Response>;
}

const ACCENT = '#0369a1';

function SafeImagePreview({ url, alt }: { url: string; alt: string }) {
  const safe = sanitizeExternalUrl(url);
  if (!safe) {
    return (
      <div className="w-full h-28 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400 text-xs gap-1">
        <ImageIcon className="w-5 h-5" />
        <span>URL gambar kosong atau tidak valid (hanya http/https)</span>
      </div>
    );
  }
  return (
    <div className="w-full h-28 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
      <img
        src={safe}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TOURS TAB                                                                  */
/* -------------------------------------------------------------------------- */
export const ToursTab: React.FC<{
  tours: CatalogTour[];
  apiFetch: AdminFetchFn;
  onChanged: (msg?: string) => Promise<void>;
}> = ({ tours, apiFetch, onChanged }) => {
  const [editing, setEditing] = useState<Partial<CatalogTour> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const openNew = () => {
    setIsNew(true);
    setError('');
    setEditing({
      title: '',
      titleEn: '',
      tag: 'Private Tour',
      duration: 'Hingga 10 Jam (Full Day)',
      durationEn: 'Up to 10 hours',
      priceUsd: 50,
      imageUrl: '',
      description: '',
      descriptionEn: '',
      destinations: [],
      inclusions: ['Private air-conditioned car', 'English-speaking driver', 'Fuel included'],
      exclusions: ['Entrance tickets & meals'],
      isActive: true,
      sortOrder: tours.length + 1,
    });
  };

  const openEdit = (t: CatalogTour) => {
    setIsNew(false);
    setError('');
    setEditing({ ...t });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      const url = isNew ? '/api/admin/tours' : `/api/admin/tours/${encodeURIComponent(editing.id || '')}`;
      const method = isNew ? 'POST' : 'PUT';
      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(editing),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Gagal menyimpan paket tour.');
        return;
      }
      setEditing(null);
      setNotice(isNew ? 'Paket tour ditambahkan.' : 'Perubahan paket tour disimpan.');
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (t: CatalogTour) => {
    const res = await apiFetch(`/api/admin/tours/${encodeURIComponent(t.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !t.isActive }),
    });
    if (res.ok) {
      setNotice(t.isActive ? `${t.title} dinonaktifkan.` : `${t.title} diaktifkan.`);
      await onChanged();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/admin/tours/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = (await res.json().catch(() => ({}))) as { softDisabled?: boolean; reason?: string; error?: string };
    setConfirmDeleteId(null);
    if (!res.ok) {
      setNotice(data.error || 'Gagal menghapus paket.');
      return;
    }
    setNotice(data.softDisabled ? data.reason || 'Dinonaktifkan karena memiliki riwayat booking.' : 'Paket tour dihapus.');
    await onChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Paket Tour</h2>
          <p className="text-xs text-slate-500">Perubahan harga & status aktif langsung tampil di storefront publik.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          style={{ backgroundColor: ACCENT }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white hover:opacity-90 transition cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Tour</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-sky-200 bg-sky-50 text-xs text-sky-900">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
              <th className="py-2.5 px-3">Paket</th>
              <th className="py-2.5 px-3">Durasi</th>
              <th className="py-2.5 px-3 text-right">Harga (USD)</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tours.map((t) => {
              const safeImg = sanitizeExternalUrl(t.imageUrl);
              return (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-md overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                        {safeImg ? (
                          <img src={safeImg} alt={t.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{t.title}</div>
                        <div className="text-[11px] text-slate-500 truncate">{t.slug}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{t.duration}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    ${t.priceUsd}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(t)}
                      className={`text-[11px] font-medium underline-offset-2 hover:underline cursor-pointer ${
                        t.isActive ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {t.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {confirmDeleteId === t.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDelete(t.id)}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-medium cursor-pointer"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[11px] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"
                          aria-label={`Edit ${t.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(t.id)}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                          aria-label={`Hapus ${t.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setEditing(null)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {isNew ? 'Tambah Paket Tour' : `Edit: ${editing.title}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
              {error && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Judul (ID)</label>
                  <input
                    required
                    value={editing.title || ''}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Title (EN)</label>
                  <input
                    value={editing.titleEn || ''}
                    onChange={(e) => setEditing({ ...editing, titleEn: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Harga (USD)</label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={editing.priceUsd ?? 0}
                    onChange={(e) => setEditing({ ...editing, priceUsd: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Durasi</label>
                  <input
                    value={editing.duration || ''}
                    onChange={(e) => setEditing({ ...editing, duration: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Urutan</label>
                  <input
                    type="number"
                    min={0}
                    value={editing.sortOrder ?? 0}
                    onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Tag</label>
                <input
                  value={editing.tag || ''}
                  onChange={(e) => setEditing({ ...editing, tag: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-slate-600 font-medium">URL Gambar (https://)</label>
                <input
                  value={editing.imageUrl || ''}
                  onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
                <SafeImagePreview url={editing.imageUrl || ''} alt={editing.title || 'Preview'} />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Deskripsi</label>
                <textarea
                  rows={3}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value, descriptionEn: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Destinasi (1 per baris)</label>
                <textarea
                  rows={3}
                  value={(editing.destinations || []).join('\n')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      destinations: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Inclusions (1 per baris)</label>
                <textarea
                  rows={3}
                  value={(editing.inclusions || []).join('\n')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      inclusions: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isActive !== false}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="text-slate-700 font-medium">Tampilkan di storefront publik</span>
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{ backgroundColor: ACCENT }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* VEHICLES TAB                                                               */
/* -------------------------------------------------------------------------- */
export const VehiclesTab: React.FC<{
  vehicles: CatalogVehicle[];
  apiFetch: AdminFetchFn;
  onChanged: () => Promise<void>;
}> = ({ vehicles, apiFetch, onChanged }) => {
  const [editing, setEditing] = useState<Partial<CatalogVehicle> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const openNew = () => {
    setIsNew(true);
    setError('');
    setEditing({
      name: '',
      imageUrl: '',
      capacity: 6,
      priceUsdPerDay: 50,
      priceNote: '/ hari (dengan driver)',
      transmission: 'Automatic',
      isActive: true,
      sortOrder: vehicles.length + 1,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      const url = isNew ? '/api/admin/vehicles' : `/api/admin/vehicles/${encodeURIComponent(editing.id || '')}`;
      const res = await apiFetch(url, {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify(editing),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Gagal menyimpan kendaraan.');
        return;
      }
      setEditing(null);
      setNotice(isNew ? 'Kendaraan ditambahkan.' : 'Perubahan kendaraan disimpan.');
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (v: CatalogVehicle) => {
    const res = await apiFetch(`/api/admin/vehicles/${encodeURIComponent(v.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !v.isActive }),
    });
    if (res.ok) await onChanged();
  };

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/admin/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = (await res.json().catch(() => ({}))) as { softDisabled?: boolean; reason?: string; error?: string };
    setConfirmDeleteId(null);
    if (!res.ok) {
      setNotice(data.error || 'Gagal menghapus kendaraan.');
      return;
    }
    setNotice(data.softDisabled ? data.reason || 'Kendaraan dinonaktifkan.' : 'Kendaraan dihapus.');
    await onChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Rental Mobil</h2>
          <p className="text-xs text-slate-500">Kelola armada, kapasitas, dan tarif harian sewa mobil.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          style={{ backgroundColor: ACCENT }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Kendaraan</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-sky-200 bg-sky-50 text-xs text-sky-900">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
              <th className="py-2.5 px-3">Kendaraan</th>
              <th className="py-2.5 px-3">Transmisi</th>
              <th className="py-2.5 px-3 text-right">Kapasitas</th>
              <th className="py-2.5 px-3 text-right">Tarif/Hari (USD)</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vehicles.map((v) => {
              const safeImg = sanitizeExternalUrl(v.imageUrl);
              return (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-12 h-9 rounded-md overflow-hidden border border-slate-200 bg-slate-50 shrink-0 flex items-center justify-center">
                        {safeImg ? (
                          <img src={safeImg} alt={v.name} referrerPolicy="no-referrer" className="w-full h-full object-contain" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <span className="font-medium text-slate-900">{v.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{v.transmission}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{v.capacity} org</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">${v.priceUsdPerDay}</td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => void handleToggle(v)}
                      className={`text-[11px] font-medium hover:underline cursor-pointer ${v.isActive ? 'text-emerald-700' : 'text-slate-400'}`}
                    >
                      {v.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {confirmDeleteId === v.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => void handleDelete(v.id)} className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-medium cursor-pointer">Hapus</button>
                        <button type="button" onClick={() => setConfirmDeleteId(null)} className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[11px] cursor-pointer">Batal</button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => { setIsNew(false); setError(''); setEditing({ ...v }); }} className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => setConfirmDeleteId(v.id)} className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setEditing(null)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{isNew ? 'Tambah Kendaraan' : `Edit: ${editing.name}`}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
              {error && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}
              <div>
                <label className="block text-slate-600 font-medium mb-1">Nama Kendaraan</label>
                <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Tarif/Hari (USD)</label>
                  <input type="number" min={0} required value={editing.priceUsdPerDay ?? 0} onChange={(e) => setEditing({ ...editing, priceUsdPerDay: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600" />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Kapasitas (kursi)</label>
                  <input type="number" min={1} max={60} required value={editing.capacity ?? 5} onChange={(e) => setEditing({ ...editing, capacity: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Transmisi</label>
                  <input value={editing.transmission || ''} onChange={(e) => setEditing({ ...editing, transmission: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600" />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Urutan</label>
                  <input type="number" min={0} value={editing.sortOrder ?? 0} onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="block text-slate-600 font-medium">URL Gambar (https://)</label>
                <input value={editing.imageUrl || ''} onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600" />
                <SafeImagePreview url={editing.imageUrl || ''} alt={editing.name || 'Preview'} />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editing.isActive !== false} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
                <span className="text-slate-700 font-medium">Tampilkan di storefront publik</span>
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setEditing(null)} className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer">Batal</button>
              <button type="submit" disabled={saving} style={{ backgroundColor: ACCENT }} className="px-4 py-2 rounded-lg text-xs font-medium text-white cursor-pointer">{saving ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* ADDONS TAB                                                                 */
/* -------------------------------------------------------------------------- */
export const AddonsTab: React.FC<{
  addons: CatalogAddon[];
  apiFetch: AdminFetchFn;
  onChanged: () => Promise<void>;
}> = ({ addons, apiFetch, onChanged }) => {
  const [editing, setEditing] = useState<Partial<CatalogAddon> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const openNew = () => {
    setIsNew(true);
    setError('');
    setEditing({
      name: '',
      nameEn: '',
      description: '',
      priceUsd: 10,
      pricingUnit: 'per_booking',
      isActive: true,
      sortOrder: addons.length + 1,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      const url = isNew ? '/api/admin/addons' : `/api/admin/addons/${encodeURIComponent(editing.id || '')}`;
      const res = await apiFetch(url, {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify(editing),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Gagal menyimpan add-on.');
        return;
      }
      setEditing(null);
      setNotice(isNew ? 'Add-on ditambahkan.' : 'Perubahan add-on disimpan.');
      await onChanged();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await apiFetch(`/api/admin/addons/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = (await res.json().catch(() => ({}))) as { softDisabled?: boolean; reason?: string; error?: string };
    setConfirmDeleteId(null);
    if (!res.ok) {
      setNotice(data.error || 'Gagal menghapus add-on.');
      return;
    }
    setNotice(data.softDisabled ? data.reason || 'Add-on dinonaktifkan.' : 'Add-on dihapus.');
    await onChanged();
  };

  const unitLabel = (u: CatalogAddon['pricingUnit']) =>
    u === 'per_guest' ? 'Per Tamu' : u === 'per_car' ? 'Per Mobil' : 'Per Booking';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Add-on Layanan</h2>
          <p className="text-xs text-slate-500">Tambahan opsional yang otomatis dihitung di server saat checkout.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          style={{ backgroundColor: ACCENT }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Add-on</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-sky-200 bg-sky-50 text-xs text-sky-900">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-medium">
              <th className="py-2.5 px-3">Nama Add-on</th>
              <th className="py-2.5 px-3">Satuan</th>
              <th className="py-2.5 px-3 text-right">Harga (USD)</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {addons.map((a) => (
              <tr key={a.id} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3">
                  <div className="font-medium text-slate-900">{a.name}</div>
                  <div className="text-[11px] text-slate-500">{a.description}</div>
                </td>
                <td className="py-2.5 px-3 text-slate-600">{unitLabel(a.pricingUnit)}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">${a.priceUsd}</td>
                <td className="py-2.5 px-3 text-[11px] font-medium">
                  <span className={a.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                    {a.isActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  {confirmDeleteId === a.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => void handleDelete(a.id)} className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-medium cursor-pointer">Hapus</button>
                      <button type="button" onClick={() => setConfirmDeleteId(null)} className="px-2 py-1 rounded border border-slate-300 text-slate-600 text-[11px] cursor-pointer">Batal</button>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => { setIsNew(false); setError(''); setEditing({ ...a }); }} className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => setConfirmDeleteId(a.id)} className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setEditing(null)}>
          <form onSubmit={handleSave} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{isNew ? 'Tambah Add-on' : `Edit: ${editing.name}`}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
              {error && <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}
              <div>
                <label className="block text-slate-600 font-medium mb-1">Nama Add-on (ID)</label>
                <input required value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600" />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Name (EN)</label>
                <input value={editing.nameEn || ''} onChange={(e) => setEditing({ ...editing, nameEn: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Harga (USD)</label>
                  <input type="number" min={0} step={0.5} required value={editing.priceUsd ?? 0} onChange={(e) => setEditing({ ...editing, priceUsd: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums focus:outline-none focus:border-sky-600" />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Satuan Harga</label>
                  <select
                    value={editing.pricingUnit || 'per_booking'}
                    onChange={(e) => setEditing({ ...editing, pricingUnit: e.target.value as CatalogAddon['pricingUnit'] })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-600"
                  >
                    <option value="per_booking">Per Booking</option>
                    <option value="per_guest">Per Tamu</option>
                    <option value="per_car">Per Mobil</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Deskripsi</label>
                <textarea rows={2} value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={editing.isActive !== false} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} />
                <span className="text-slate-700 font-medium">Aktif</span>
              </label>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setEditing(null)} className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer">Batal</button>
              <button type="submit" disabled={saving} style={{ backgroundColor: ACCENT }} className="px-4 py-2 rounded-lg text-xs font-medium text-white cursor-pointer">{saving ? 'Menyimpan...' : 'Simpan'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
