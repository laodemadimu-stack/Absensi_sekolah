export type UserRole = 'developer' | 'kepala_sekolah' | 'guru' | 'petugas_piket';

export interface UserProfile {
  id: string;
  school_id: string | null;
  role: UserRole;
  username: string;
  email: string;
  full_name: string;
  nip: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
}

export interface SchoolSummary {
  id: string;
  name: string;
  npsn: string | null;
  timezone: string;
  is_active: boolean;
}

export interface ServerTimePayload {
  iso: string;
  epochMs: number;
  wib: string;
  wita: string;
  wit: string;
}

export interface HealthStatus {
  ok: boolean;
  serverConfigured: boolean;
  clientConfigured: boolean;
  hasDeveloper: boolean;
  serverTime: ServerTimePayload;
}

export interface RlsVerificationResult {
  role: UserRole;
  schoolId: string | null;
  visibleProfilesCount: number;
  visibleSchoolsCount: number;
  qrSecretsBlockedForClient: boolean;
  checkedAt: ServerTimePayload;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  developer: 'Developer',
  kepala_sekolah: 'Kepala Sekolah',
  guru: 'Guru',
  petugas_piket: 'Petugas Piket',
};

export const ROLE_CAPABILITIES: Record<UserRole, string[]> = {
  developer: [
    'Mendaftarkan, mengubah, menonaktifkan sekolah serta akun Kepala Sekolah',
    'Mereset kata sandi pengguna lintas sekolah secara terpusat',
    'Mengakses seluruh data sekolah, pengaturan sistem, dan log aktivitas global',
  ],
  kepala_sekolah: [
    'Mengelola data master sekolah: guru, siswa, kelas, mata pelajaran, dan jadwal',
    'Mengatur jam masuk, batas terlambat, jam pulang, hari libur, dan zona waktu',
    'Membuat akun Guru dan Petugas Piket, impor Excel, serta mengelola template WhatsApp',
  ],
  guru: [
    'Absensi datang dan pulang melalui pemindaian QR dinamis 30 detik di layar sekolah',
    'Memindai QR ruang kelas sesuai jadwal dan mencatat kehadiran siswa per jam pelajaran',
    'Melihat riwayat kehadiran pribadi dan status kelas',
  ],
  petugas_piket: [
    'Memindai kartu QR acak siswa saat datang dan pulang di gerbang sekolah',
    'Melihat verifikasi foto dan nama siswa dengan penanda terlambat otomatis dari jam server',
    'Menolak pemindaian ganda secara otomatis pada hari yang sama',
  ],
};
