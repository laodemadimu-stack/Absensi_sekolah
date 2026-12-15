import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabase';
import { ROLE_LABELS, type UserProfile } from '../types/auth';

interface ForcePasswordChangeViewProps {
  accessToken: string;
  profile: UserProfile;
  onSuccess: (updatedProfile: UserProfile, newAccessToken?: string) => void;
  onLogout: () => void;
}

export function ForcePasswordChangeView({
  accessToken,
  profile,
  onSuccess,
  onLogout,
}: ForcePasswordChangeViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checks = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    digit: /[0-9]/.test(newPassword),
    match: Boolean(newPassword) && newPassword === confirmPassword,
  };

  const allValid = checks.length && checks.upper && checks.lower && checks.digit && checks.match;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!currentPassword) {
      setErrorMessage('Kata sandi saat ini wajib diisi.');
      return;
    }

    if (!allValid) {
      setErrorMessage('Pastikan kata sandi baru memenuhi semua ketentuan di bawah.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.error || 'Gagal mengganti kata sandi.');
        return;
      }

      const supabase = getSupabaseClient();
      if (supabase && data.session) {
        await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
      }

      onSuccess(data.profile, data.session?.access_token);
    } catch {
      setErrorMessage('Gagal menghubungi server. Periksa koneksi jaringan Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">Wajib Ganti Kata Sandi</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {profile.full_name} · {profile.username} · {ROLE_LABELS[profile.role]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Demi keamanan akun pada login pertama, Anda wajib menetapkan kata sandi baru sebelum mengakses dashboard.
        </p>

        {errorMessage && (
          <div role="alert" className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-800 text-xs sm:text-sm">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="force-current-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
              Kata Sandi Saat Ini
            </label>
            <input
              id="force-current-pw"
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Masukkan kata sandi awal Anda"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              disabled={submitting}
            />
          </div>

          <div>
            <label htmlFor="force-new-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
              Kata Sandi Baru
            </label>
            <input
              id="force-new-pw"
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              disabled={submitting}
            />
          </div>

          <div>
            <label htmlFor="force-confirm-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
              Konfirmasi Kata Sandi Baru
            </label>
            <input
              id="force-confirm-pw"
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              disabled={submitting}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPasswords((prev) => !prev)}
            className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {showPasswords ? 'Sembunyikan semua kata sandi' : 'Tampilkan semua kata sandi'}
          </button>

          <ul className="space-y-1.5 text-xs pt-1 border-t border-slate-100">
            {[
              { ok: checks.length, label: 'Minimal 8 karakter' },
              { ok: checks.upper, label: 'Mengandung minimal 1 huruf besar (A-Z)' },
              { ok: checks.lower, label: 'Mengandung minimal 1 huruf kecil (a-z)' },
              { ok: checks.digit, label: 'Mengandung minimal 1 angka (0-9)' },
              { ok: checks.match, label: 'Konfirmasi kata sandi cocok' },
            ].map((item) => (
              <li
                key={item.label}
                className={`flex items-center gap-2 ${item.ok ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}
              >
                <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${item.ok ? 'text-emerald-600' : 'text-slate-300'}`} />
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          <button
            type="submit"
            disabled={submitting || !allValid}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
          </button>
        </form>
      </div>
    </div>
  );
}
