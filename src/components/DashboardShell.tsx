import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Database,
  FileCode2,
  Home,
  KeyRound,
  LogOut,
  QrCode,
  Shield,
  UserCheck,
} from 'lucide-react';
import {
  ROLE_CAPABILITIES,
  ROLE_LABELS,
  type RlsVerificationResult,
  type SchoolSummary,
  type ServerTimePayload,
  type UserProfile,
} from '../types/auth';

interface DashboardShellProps {
  accessToken: string;
  profile: UserProfile;
  school: SchoolSummary | null;
  serverTime: ServerTimePayload | null;
  onProfileUpdated: (updated: UserProfile, newAccessToken?: string) => void;
  onOpenSetupGuide: () => void;
  onLogout: () => void;
}

type TabKey = 'beranda' | 'akses' | 'akun';

const ROADMAP_PHASES = [
  {
    phase: 'Tahap 1',
    title: 'Skrip SQL, Login, Peran & Akun Developer',
    status: 'Aktif & Terpasang',
    ready: true,
  },
  {
    phase: 'Tahap 2',
    title: 'Panel Developer & Kepala Sekolah, Data Master, Jadwal & Kartu QR',
    status: 'Menunggu Tahap Berikutnya',
    ready: false,
  },
  {
    phase: 'Tahap 3',
    title: 'Pemindaian QR Dinamis Guru (30s) & Kartu QR Siswa',
    status: 'Menunggu Tahap Berikutnya',
    ready: false,
  },
  {
    phase: 'Tahap 4',
    title: 'Absensi di Kelas & Dashboard Monitor Kotak Hijau/Merah Realtime',
    status: 'Menunggu Tahap Berikutnya',
    ready: false,
  },
  {
    phase: 'Tahap 5',
    title: 'Notifikasi WhatsApp Orang Tua (Fonnte / WA Cloud API) & Log',
    status: 'Menunggu Tahap Berikutnya',
    ready: false,
  },
  {
    phase: 'Tahap 6',
    title: 'Laporan Rekap Harian/Mingguan/Bulanan & Ekspor Excel/PDF',
    status: 'Menunggu Tahap Berikutnya',
    ready: false,
  },
];

export function DashboardShell({
  accessToken,
  profile,
  school,
  serverTime,
  onProfileUpdated,
  onOpenSetupGuide,
  onLogout,
}: DashboardShellProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('beranda');
  const [rlsChecking, setRlsChecking] = useState(false);
  const [rlsResult, setRlsResult] = useState<RlsVerificationResult | null>(null);
  const [rlsError, setRlsError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleVerifyRls = async () => {
    setRlsChecking(true);
    setRlsError(null);
    try {
      const response = await fetch('/api/auth/verify-rls', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await response.json();
      if (!response.ok) {
        setRlsError(data.error || 'Gagal menjalankan verifikasi RLS.');
        return;
      }
      setRlsResult(data);
    } catch {
      setRlsError('Tidak dapat terhubung ke server.');
    } finally {
      setRlsChecking(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMessage(null);

    if (!currentPassword || !newPassword || newPassword !== confirmPassword) {
      setPwMessage({ type: 'err', text: 'Periksa kembali kata sandi saat ini dan konfirmasi kata sandi baru.' });
      return;
    }

    setPwSaving(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setPwMessage({ type: 'err', text: data.error || 'Gagal mengganti kata sandi.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMessage({ type: 'ok', text: 'Kata sandi berhasil diperbarui.' });
      onProfileUpdated(data.profile, data.session?.access_token);
    } catch {
      setPwMessage({ type: 'err', text: 'Gagal menghubungi server.' });
    } finally {
      setPwSaving(false);
    }
  };

  const navItems: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'beranda', label: 'Beranda', icon: Home },
    { key: 'akses', label: 'Hak Akses', icon: Shield },
    { key: 'akun', label: 'Akun', icon: KeyRound },
  ];

  const capabilities = ROLE_CAPABILITIES[profile.role];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-slate-900 truncate">
            AbsensiQR Sekolah
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenSetupGuide}
            className="w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <FileCode2 className="w-4 h-4 shrink-0" />
            <span className="truncate">Skrip SQL Supabase</span>
          </button>
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-3 py-2">
            <p className="text-sm font-semibold text-slate-900 truncate">{profile.full_name}</p>
            <p className="text-xs text-slate-500 truncate">
              {profile.username} · {ROLE_LABELS[profile.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[44px] flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Top Bar Mobile (<= 56px) */}
      <header className="md:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <span className="text-sm font-semibold text-slate-900 truncate">
            {ROLE_LABELS[profile.role]}
          </span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 hover:text-red-700"
          aria-label="Keluar dari akun"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </header>

      {/* Area Konten Utama */}
      <div className="flex-1 md:pl-64 pb-20 md:pb-10">
        {/* Desktop Breadcrumb Bar */}
        <div className="hidden md:flex h-16 px-8 bg-white border-b border-slate-200 items-center justify-between">
          <div className="text-sm text-slate-600">
            <span className="text-slate-400">Tahap 1</span>
            <span className="mx-2 text-slate-300">/</span>
            <span className="font-semibold text-slate-900">
              {navItems.find((i) => i.key === activeTab)?.label}
            </span>
          </div>
          <div className="text-xs font-mono text-slate-600 tabular-nums">
            Server WIB: {serverTime?.wib || 'Memuat...'}
          </div>
        </div>

        <main className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
          {activeTab === 'beranda' && (
            <>
              {/* Identitas Sesi Aktif */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-teal-700">Sesi Terautentikasi · Tahap 1</p>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{profile.full_name}</h1>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {profile.username} · {ROLE_LABELS[profile.role]} ·{' '}
                      {school ? school.name : 'Kontrol Global Lintas Sekolah'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>Akun Aktif &amp; Kata Sandi Terverifikasi</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">Email Auth</p>
                    <p className="text-sm font-mono text-slate-900 mt-0.5 truncate">{profile.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Zona Waktu Sekolah</p>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">
                      {school?.timezone || 'Asia/Jakarta (WIB)'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Jam Server Saat Ini</p>
                    <p className="text-sm font-mono text-slate-900 tabular-nums mt-0.5">
                      {serverTime?.wib || 'Menghubungkan...'}
                    </p>
                  </div>
                </div>
              </section>

              {/* Verifikasi RLS & Koneksi Database */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-teal-700" />
                      <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                        Uji Isolasi Data &amp; Row Level Security (RLS)
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Memverifikasi bahwa akses token Supabase Anda mematuhi aturan isolasi sekolah dan melindungi
                      tabel rahasia QR di database.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyRls}
                    disabled={rlsChecking}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {rlsChecking ? 'Menguji...' : 'Jalankan Uji RLS'}
                  </button>
                </div>

                {rlsError && (
                  <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs sm:text-sm">
                    {rlsError}
                  </div>
                )}

                {rlsResult && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100">
                    <div>
                      <p className="text-xs text-slate-500">Peran Terbaca</p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5">{ROLE_LABELS[rlsResult.role]}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Profil Dapat Diakses</p>
                      <p className="text-sm font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {rlsResult.visibleProfilesCount} baris
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Sekolah Dapat Diakses</p>
                      <p className="text-sm font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {rlsResult.visibleSchoolsCount} sekolah
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Proteksi Rahasia QR</p>
                      <p
                        className={`text-sm font-semibold mt-0.5 ${
                          rlsResult.qrSecretsBlockedForClient ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {rlsResult.qrSecretsBlockedForClient ? 'Terlindungi (Diblokir Klien)' : 'Perlu Periksa RLS'}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              {/* Jam Server Multi-Zona Indonesia */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-700" />
                  <h2 className="text-base font-semibold text-slate-900">Referensi Jam Server Indonesia</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">WIB (Asia/Jakarta)</p>
                    <p className="text-sm font-mono text-slate-900 tabular-nums mt-0.5">{serverTime?.wib || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">WITA (Asia/Makassar)</p>
                    <p className="text-sm font-mono text-slate-900 tabular-nums mt-0.5">{serverTime?.wita || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">WIT (Asia/Jayapura)</p>
                    <p className="text-sm font-mono text-slate-900 tabular-nums mt-0.5">{serverTime?.wit || '-'}</p>
                  </div>
                </div>
              </section>
            </>
          )}

          {activeTab === 'akses' && (
            <>
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-900">
                    Hak Akses Peran: {ROLE_LABELS[profile.role]}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Kebijakan akses ditegakkan pada level server Node.js sekaligus Row Level Security di PostgreSQL.
                  </p>
                </div>
                <ul className="space-y-2.5 pt-2 border-t border-slate-100 text-sm text-slate-700">
                  {capabilities.map((cap) => (
                    <li key={cap} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Tahapan Pembangunan Sistem</h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    Aplikasi dibangun bertahap agar setiap fondasi dapat diuji sebelum melanjutkan ke fitur berikutnya.
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {ROADMAP_PHASES.map((item) => (
                    <div key={item.phase} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {item.phase}: {item.title}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          item.ready ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {activeTab === 'akun' && (
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 max-w-xl space-y-5">
              <div>
                <h1 className="text-lg font-bold text-slate-900">Pengaturan Keamanan Akun</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Perbarui kata sandi Anda secara berkala. Minimal 8 karakter dengan huruf besar, huruf kecil, dan angka.
                </p>
              </div>

              {pwMessage && (
                <div
                  className={`p-3.5 rounded-xl border text-xs sm:text-sm ${
                    pwMessage.type === 'ok'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {pwMessage.text}
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label htmlFor="acc-current-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Kata Sandi Saat Ini
                  </label>
                  <input
                    id="acc-current-pw"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    disabled={pwSaving}
                  />
                </div>
                <div>
                  <label htmlFor="acc-new-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Kata Sandi Baru
                  </label>
                  <input
                    id="acc-new-pw"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    disabled={pwSaving}
                  />
                </div>
                <div>
                  <label htmlFor="acc-confirm-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Konfirmasi Kata Sandi Baru
                  </label>
                  <input
                    id="acc-confirm-pw"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    disabled={pwSaving}
                  />
                </div>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {pwSaving ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                </button>
              </form>

              <div className="pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onOpenSetupGuide}
                  className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-teal-700 hover:text-teal-800"
                >
                  <FileCode2 className="w-4 h-4" />
                  <span>Lihat Skrip SQL &amp; Panduan Supabase</span>
                </button>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Bottom Tab Bar Mobile (<= 64px) */}
      <nav
        aria-label="Navigasi utama"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-t border-slate-200 grid grid-cols-3 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] leading-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
