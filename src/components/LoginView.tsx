import React, { useState } from 'react';
import { Eye, EyeOff, Lock, QrCode, Server, ShieldCheck, User } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabase';
import type { HealthStatus, SchoolSummary, ServerTimePayload, UserProfile } from '../types/auth';

interface LoginViewProps {
  health: HealthStatus | null;
  serverTime: ServerTimePayload | null;
  onOpenSetupGuide: () => void;
  onLoginSuccess: (payload: {
    accessToken: string;
    profile: UserProfile;
    school: SchoolSummary | null;
  }) => void;
}

export function LoginView({
  health,
  serverTime,
  onOpenSetupGuide,
  onLoginSuccess,
}: LoginViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bootstrapMode, setBootstrapMode] = useState(false);

  const isConfigured = Boolean(health?.serverConfigured && health?.clientConfigured);
  const needsDeveloperBootstrap = Boolean(isConfigured && health && !health.hasDeveloper);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (bootstrapMode) {
      if (!password) {
        setErrorMessage('Masukkan kata sandi awal untuk aktivasi Developer.');
        return;
      }

      setSubmitting(true);
      try {
        const response = await fetch('/api/auth/bootstrap-developer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });

        const data = await response.json();
        if (!response.ok) {
          setErrorMessage(data.error || 'Gagal mengaktifkan akun Developer.');
          return;
        }

        const supabase = getSupabaseClient();
        if (supabase && data.session) {
          await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          });
        }

        onLoginSuccess({
          accessToken: data.session.access_token,
          profile: data.profile,
          school: data.school,
        });
      } catch {
        setErrorMessage('Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!identifier.trim() || !password) {
      setErrorMessage('Nama pengguna/email dan kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.error || 'Gagal masuk ke sistem.');
        return;
      }

      const supabase = getSupabaseClient();
      if (supabase && data.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      onLoginSuccess({
        accessToken: data.session.access_token,
        profile: data.profile,
        school: data.school,
      });
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900 truncate">
              AbsensiQR Sekolah
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenSetupGuide}
            className="min-h-[44px] px-3 py-2 text-xs font-medium text-teal-800 hover:text-teal-900 hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Panduan Setup Supabase
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 lg:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Kolom Kiri: Konteks Sistem & Jam Server */}
          <section className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 lg:p-10 order-2 lg:order-1">
            <div className="space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-medium text-teal-700 tracking-wide">
                  Sistem Absensi Sekolah Berbasis QR Code
                </p>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                  Kendali Kehadiran Sekolah yang Akurat dan Terisolasi per Sekolah
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  Masuk menggunakan akun yang didaftarkan oleh Developer atau Kepala Sekolah. Seluruh pencatatan
                  waktu mengikuti jam server otoritatif dengan perlindungan hak akses berbasis peran di database.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="py-2 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>Tanpa Pendaftaran Mandiri</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Akun Kepala Sekolah dibuat oleh Developer; akun Guru dan Petugas Piket dikelola Kepala Sekolah.
                  </p>
                </div>

                <div className="py-2 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Server className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>Validasi Jam &amp; QR di Server</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Waktu absensi memakai jam server (WIB/WITA/WIT) sehingga kebal terhadap manipulasi jam perangkat.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Waktu Server Otoritatif (WIB)</p>
                <p className="text-sm font-mono font-medium text-slate-900 tabular-nums mt-0.5">
                  {serverTime?.wib || 'Memuat jam server...'}
                </p>
              </div>
              <div className="text-xs text-slate-500">
                Peran: Developer · Kepala Sekolah · Guru · Petugas Piket
              </div>
            </div>
          </section>

          {/* Kolom Kanan: Formulir Login Mobile-First */}
          <section className="lg:col-span-5 flex flex-col justify-center bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 order-1 lg:order-2">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-900">
                {bootstrapMode ? 'Aktivasi Akun Developer' : 'Masuk ke Sistem'}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {bootstrapMode
                  ? 'Daftarkan akun Developer pertama (ian.bandaesse24@gmail.com) langsung ke Supabase.'
                  : 'Masukkan nama pengguna atau alamat email sekolah Anda.'}
              </p>
            </div>

            {health && !isConfigured && (
              <div className="mb-5 p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-2">
                <p className="font-semibold">Konfigurasi Supabase Belum Lengkap</p>
                <p className="leading-relaxed">
                  Secrets Supabase belum terdeteksi. Buka Panduan Setup Supabase untuk melihat daftar variabel
                  Secrets dan skrip SQL yang harus dijalankan.
                </p>
                <button
                  type="button"
                  onClick={onOpenSetupGuide}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-900 text-white font-medium hover:bg-amber-800 transition-colors"
                >
                  Lihat Panduan Setup
                </button>
              </div>
            )}

            {needsDeveloperBootstrap && !bootstrapMode && (
              <div className="mb-5 p-4 rounded-xl border border-teal-200 bg-teal-50 text-teal-900 text-xs space-y-2">
                <p className="font-semibold">Akun Developer Belum Terdaftar di Database</p>
                <p className="leading-relaxed">
                  Jika Anda sudah menjalankan <span className="font-mono">schema.sql</span>, aktifkan akun Developer{' '}
                  <span className="font-mono">ian.bandaesse24@gmail.com</span> dalam satu langkah di sini.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setBootstrapMode(true);
                  }}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-teal-700 text-white font-medium hover:bg-teal-800 transition-colors"
                >
                  Aktifkan Developer Sekarang
                </button>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs sm:text-sm"
              >
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {bootstrapMode ? (
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1.5">Email Developer</label>
                  <div className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-sm font-mono">
                    ian.bandaesse24@gmail.com
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor="login-identifier" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Nama Pengguna atau Email
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Contoh: ian.bandaesse24@gmail.com"
                      className="w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                      disabled={submitting}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-800 mb-1.5">
                  {bootstrapMode ? 'Kata Sandi Awal' : 'Kata Sandi'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={bootstrapMode ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="w-full min-h-[48px] pl-10 pr-12 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 rounded-lg"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60 transition-all cursor-pointer"
              >
                {submitting
                  ? 'Memproses...'
                  : bootstrapMode
                    ? 'Aktifkan & Masuk sebagai Developer'
                    : 'Masuk ke Sistem'}
              </button>

              {bootstrapMode && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setBootstrapMode(false);
                  }}
                  className="w-full min-h-[44px] text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Kembali ke Login Biasa
                </button>
              )}
            </form>

            <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1">
              <p>
                Login Developer menggunakan email{' '}
                <span className="font-mono text-slate-700">ian.bandaesse24@gmail.com</span>.
              </p>
              <p>Pada login pertama, sistem mewajibkan penggantian kata sandi awal.</p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
