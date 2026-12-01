import React, { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { CompanyProfile } from '../types';

interface CompanySettingsModalProps {
  open: boolean;
  onClose: () => void;
  company: CompanyProfile;
  onSaveCompany: (profile: CompanyProfile) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => boolean;
  onResetToSample: () => void;
  onClearAllData: () => void;
}

function normalizeLogoToPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Geçersiz görsel dosyası.'));
      img.onload = () => {
        const maxWidth = 480;
        const maxHeight = 240;
        let width = img.naturalWidth || maxWidth;
        let height = img.naturalHeight || maxHeight;

        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas başlatılamadı.'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const CompanySettingsModal: React.FC<CompanySettingsModalProps> = ({
  open,
  onClose,
  company,
  onSaveCompany,
  onExportBackup,
  onImportBackup,
  onResetToSample,
  onClearAllData,
}) => {
  const [name, setName] = useState(company.name);
  const [subtitle, setSubtitle] = useState(company.subtitle);
  const [phone, setPhone] = useState(company.phone);
  const [address, setAddress] = useState(company.address);
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(
    company.logoDataUrl
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setName(company.name);
    setSubtitle(company.subtitle);
    setPhone(company.phone);
    setAddress(company.address);
    setLogoDataUrl(company.logoDataUrl);
    setStatusMsg('');
    setConfirmClear(false);
  }, [open, company]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveCompany({
      ...company,
      name: name.trim() || company.name,
      subtitle: subtitle.trim(),
      phone: phone.trim(),
      address: address.trim(),
      logoDataUrl,
    });
    setStatusMsg('Firma bilgileri ve logo güncellendi.');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const pngDataUrl = await normalizeLogoToPng(file);
      setLogoDataUrl(pngDataUrl);
      onSaveCompany({
        ...company,
        name: name.trim() || company.name,
        subtitle: subtitle.trim(),
        phone: phone.trim(),
        address: address.trim(),
        logoDataUrl: pngDataUrl,
      });
      setStatusMsg('Logo yüklendi ve tüm PDF çıktıları için kaydedildi.');
    } catch {
      setStatusMsg('Logo dosyası işlenemedi. Lütfen PNG, JPG veya SVG seçin.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveLogo = () => {
    setLogoDataUrl(undefined);
    onSaveCompany({
      ...company,
      name: name.trim() || company.name,
      subtitle: subtitle.trim(),
      phone: phone.trim(),
      address: address.trim(),
      logoDataUrl: undefined,
    });
    setStatusMsg('Logo kaldırıldı.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = onImportBackup(text);
    setStatusMsg(
      ok
        ? 'Yedek dosyası başarıyla yüklendi.'
        : 'Geçersiz yedek dosyası formatı.'
    );
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-base font-semibold text-slate-900">
            Firma Bilgileri, Logo & Veri Yönetimi
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6 overflow-y-auto">
          {/* Logo Upload Section */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700">
              Firma Logosu (Tüm PDF Çıktılarına Eklenir)
            </div>
            <div className="flex items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              {logoDataUrl ? (
                <div className="w-24 h-14 bg-white border border-slate-200 rounded-md flex items-center justify-center p-1.5 shrink-0">
                  <img
                    src={logoDataUrl}
                    alt="Firma logosu"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
              ) : (
                <div className="w-24 h-14 bg-white border border-dashed border-slate-300 rounded-md flex items-center justify-center text-[11px] text-slate-400 shrink-0">
                  Logo Yok
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-2">
                <p className="text-xs text-slate-500">
                  Ekstre, tahsilat makbuzu, sipariş fişi ve fiyat teklifi PDF&apos;lerinin üst kısmında yer alır.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {logoDataUrl ? 'Logoyu Değiştir' : 'Logo Yükle'}
                  </button>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Kaldır
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-3 border-t border-slate-200 pt-4">
            <div className="text-xs font-semibold text-slate-700">
              PDF Çıktılarında Görünecek Firma Başlığı
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Firma Ünvanı</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Alt Başlık</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Telefon</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Adres</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Bilgileri Kaydet
              </button>
            </div>
          </form>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              Yedekleme ve Veri Sıfırlama
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                JSON Yedek İndir
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-600" />
                Yedekten Geri Yükle
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => {
                  onResetToSample();
                  setStatusMsg('Örnek başlangıç verileri geri yüklendi.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Örnek Veriye Dön
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Tüm Veriyi Temizle
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmClear(false);
                    setStatusMsg('Tüm cari ve işlem kayıtları temizlendi.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700"
                >
                  Eminim, Sıfırla
                </button>
              )}
            </div>

            {statusMsg && (
              <p className="text-xs font-medium text-emerald-700">{statusMsg}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
