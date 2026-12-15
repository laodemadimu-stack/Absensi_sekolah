import { useEffect, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { HealthStatus } from '../types/auth';

interface SetupGuideDrawerProps {
  open: boolean;
  onClose: () => void;
  health: HealthStatus | null;
}

export function SetupGuideDrawer({ open, onClose, health }: SetupGuideDrawerProps) {
  const [sqlText, setSqlText] = useState<string>('');
  const [loadingSql, setLoadingSql] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || sqlText) return;
    setLoadingSql(true);
    fetch('/api/schema-sql')
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => setSqlText(text))
      .catch(() => setSqlText(''))
      .finally(() => setLoadingSql(false));
  }, [open, sqlText]);

  if (!open) return null;

  const handleCopySql = async () => {
    if (!sqlText) return;
    try {
      await navigator.clipboard.writeText(sqlText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadSql = () => {
    if (!sqlText) return;
    const blob = new Blob([sqlText], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'schema-absensi-qr.sql';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-guide-title"
    >
      <div className="w-full md:max-w-3xl max-h-[90vh] bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="md:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 id="setup-guide-title" className="text-base font-semibold text-slate-900">
              Panduan Pengaturan Supabase (Tahap 1)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Status Koneksi Server: {health?.serverConfigured ? 'Terhubung' : 'Belum Diatur'} · Klien:{' '}
              {health?.clientConfigured ? 'Terhubung' : 'Belum Diatur'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-sm text-slate-700 leading-relaxed">
          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">1. Isi Secrets di AI Studio</h3>
            <p>
              Tambahkan variabel berikut pada panel <strong>Secrets</strong> agar aplikasi terhubung dengan proyek
              Supabase Anda:
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-xs space-y-1 text-slate-800">
              <div>SUPABASE_URL=https://kodeproyek.supabase.co</div>
              <div>SUPABASE_SERVICE_ROLE_KEY=kunci_service_role_rahasia</div>
              <div>VITE_SUPABASE_URL=https://kodeproyek.supabase.co</div>
              <div>VITE_SUPABASE_ANON_KEY=kunci_anon_publik</div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">2. Jalankan Skrip SQL di Supabase SQL Editor</h3>
            <p>
              Salin atau unduh skrip di bawah ini, lalu tempel dan jalankan di{' '}
              <strong>Supabase Dashboard → SQL Editor</strong>. Skrip ini membuat 14 tabel, relasi, indeks,
              trigger pengaman peran, bucket foto siswa, Realtime, dan kebijakan Row Level Security (RLS).
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopySql}
                disabled={!sqlText || loadingSql}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Skrip Disalin' : 'Salin Skrip SQL'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSql}
                disabled={!sqlText || loadingSql}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Unduh schema.sql
              </button>
            </div>
            {loadingSql ? (
              <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
            ) : (
              <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-900 text-slate-100 p-3 font-mono text-[11px] leading-relaxed">
                {sqlText || 'Skrip SQL tidak tersedia.'}
              </pre>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="font-semibold text-slate-900">3. Buat Akun Developer Pertama di Supabase Auth</h3>
            <ol className="list-decimal pl-5 space-y-1.5">
              <li>
                Buka <strong>Authentication → Users → Add user → Create new user</strong>.
              </li>
              <li>
                Isi Email dengan{' '}
                <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">ian.bandaesse24@gmail.com</code>,
                masukkan kata sandi awal pilihan Anda, lalu aktifkan <strong>Auto Confirm User</strong>.
              </li>
              <li>
                Jika skrip SQL dijalankan setelah user dibuat, langkah 8 otomatis menautkan profil{' '}
                <code className="font-mono">developer</code> dengan <code className="font-mono">must_change_password = true</code>{' '}
                (atau sistem akan menautkannya otomatis saat login pertama terverifikasi).
              </li>
              <li>
                Masuk ke aplikasi menggunakan <code className="font-mono">ian.bandaesse24@gmail.com</code>. Pada login
                pertama, Anda akan langsung diminta mengganti kata sandi awal.
              </li>
            </ol>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
