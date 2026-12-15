import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';

function isSupabaseServerReady(): boolean {
  return Boolean(supabaseUrl && supabaseServiceRoleKey);
}

function getSupabaseAdmin(): SupabaseClient {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Konfigurasi SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum diatur di server.');
  }
  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function getSupabaseAnonClient(accessToken?: string): SupabaseClient {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Konfigurasi VITE_SUPABASE_URL atau VITE_SUPABASE_ANON_KEY belum diatur.');
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: accessToken
      ? {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      : undefined,
  });
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    email: string;
    accessToken: string;
    profile: {
      id: string;
      school_id: string | null;
      role: 'developer' | 'kepala_sekolah' | 'guru' | 'petugas_piket';
      username: string;
      email: string;
      full_name: string;
      nip: string | null;
      phone: string | null;
      avatar_url: string | null;
      is_active: boolean;
      must_change_password: boolean;
      last_login_at: string | null;
    };
    school: {
      id: string;
      name: string;
      npsn: string | null;
      timezone: string;
      is_active: boolean;
    } | null;
  };
}

function formatTimeZones(now: Date) {
  const formatInTz = (tz: string) =>
    new Intl.DateTimeFormat('id-ID', {
      timeZone: tz,
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);

  return {
    iso: now.toISOString(),
    epochMs: now.getTime(),
    wib: formatInTz('Asia/Jakarta'),
    wita: formatInTz('Asia/Makassar'),
    wit: formatInTz('Asia/Jayapura'),
  };
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (!isSupabaseServerReady()) {
      res.status(503).json({
        error: 'Server belum terhubung ke Supabase. Lengkapi Secrets SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk kembali.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Token sesi tidak valid.' });
      return;
    }

    const admin = getSupabaseAdmin();
    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData.user) {
      res.status(401).json({ error: 'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.' });
      return;
    }

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, school_id, role, username, email, full_name, nip, phone, avatar_url, is_active, must_change_password, last_login_at')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      res.status(403).json({
        error: 'Profil pengguna belum terdaftar pada tabel profiles. Pastikan langkah SQL setup profil sudah dijalankan.',
      });
      return;
    }

    if (!profile.is_active) {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
      return;
    }

    let school = null;
    if (profile.school_id) {
      const { data: schoolData } = await admin
        .from('schools')
        .select('id, name, npsn, timezone, is_active')
        .eq('id', profile.school_id)
        .maybeSingle();

      if (!schoolData || !schoolData.is_active) {
        res.status(403).json({ error: 'Sekolah terkait akun ini sedang dinonaktifkan.' });
        return;
      }
      school = schoolData;
    }

    req.authUser = {
      id: userData.user.id,
      email: userData.user.email || profile.email,
      accessToken: token,
      profile,
      school,
    };
    next();
  } catch (err) {
    console.error('Auth middleware error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan saat memverifikasi sesi.' });
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  // 1. Health & status konfigurasi
  app.get('/api/health', async (_req, res) => {
    const serverReady = isSupabaseServerReady();
    let hasDeveloper = false;

    if (serverReady) {
      try {
        const admin = getSupabaseAdmin();
        const { count, error } = await admin
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'developer');
        if (!error) {
          hasDeveloper = (count ?? 0) > 0;
        }
      } catch {
        hasDeveloper = false;
      }
    }

    res.json({
      ok: true,
      serverConfigured: serverReady,
      clientConfigured: Boolean(supabaseUrl && supabaseAnonKey),
      hasDeveloper,
      serverTime: formatTimeZones(new Date()),
    });
  });

  // 1b. Aktivasi akun Developer pertama kali (terkunci permanen setelah 1 Developer aktif)
  app.post('/api/auth/bootstrap-developer', async (req, res) => {
    try {
      if (!isSupabaseServerReady() || !supabaseAnonKey) {
        res.status(503).json({
          error: 'Konfigurasi Supabase belum lengkap. Pastikan Secrets SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL, dan VITE_SUPABASE_ANON_KEY telah diisi.',
        });
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!password) {
        res.status(400).json({ error: 'Kata sandi wajib diisi untuk aktivasi Developer.' });
        return;
      }

      const devEmail = 'ian.bandaesse24@gmail.com';
      const admin = getSupabaseAdmin();

      const { count: existingDevCount, error: countErr } = await admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'developer');

      if (countErr) {
        res.status(503).json({
          error: 'Tabel profiles belum tersedia. Jalankan skrip schema.sql di Supabase SQL Editor terlebih dahulu.',
        });
        return;
      }

      if ((existingDevCount ?? 0) > 0) {
        res.status(403).json({ error: 'Akun Developer sudah diaktifkan. Silakan masuk melalui formulir login.' });
        return;
      }

      const authClient = getSupabaseAnonClient();
      let signInAttempt = await authClient.auth.signInWithPassword({
        email: devEmail,
        password,
      });

      if (signInAttempt.error || !signInAttempt.data.user) {
        // Cek apakah user sudah ada di auth.users sebelum mencoba membuat baru
        const { data: listData } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const existingAuthUser = listData?.users?.find((u) => u.email?.toLowerCase() === devEmail);

        if (existingAuthUser) {
          res.status(401).json({
            error: 'Email ian.bandaesse24@gmail.com sudah terdaftar di Supabase Auth dengan kata sandi lain. Gunakan formulir login biasa dengan kata sandi tersebut.',
          });
          return;
        }

        const { error: createErr } = await admin.auth.admin.createUser({
          email: devEmail,
          password,
          email_confirm: true,
          user_metadata: { full_name: 'Developer Utama' },
        });

        if (createErr) {
          res.status(400).json({
            error: `Gagal membuat akun di Supabase Auth: ${createErr.message}`,
          });
          return;
        }

        signInAttempt = await authClient.auth.signInWithPassword({
          email: devEmail,
          password,
        });
      }

      if (signInAttempt.error || !signInAttempt.data.session || !signInAttempt.data.user) {
        res.status(500).json({ error: 'Akun dibuat, namun gagal memulai sesi login.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const { data: profile, error: insertProfileErr } = await admin
        .from('profiles')
        .upsert(
          {
            id: signInAttempt.data.user.id,
            school_id: null,
            role: 'developer',
            username: devEmail,
            email: devEmail,
            full_name: 'Developer Utama',
            is_active: true,
            must_change_password: true,
            last_login_at: nowIso,
          },
          { onConflict: 'id' }
        )
        .select('id, school_id, role, username, email, full_name, nip, phone, avatar_url, is_active, must_change_password, last_login_at')
        .single();

      if (insertProfileErr || !profile) {
        res.status(500).json({ error: 'Gagal menyimpan profil Developer ke database.' });
        return;
      }

      await admin.from('activity_logs').insert({
        school_id: null,
        actor_id: profile.id,
        actor_username: profile.username,
        actor_role: profile.role,
        action: 'bootstrap_developer',
        entity_type: 'profiles',
        entity_id: profile.id,
        details: { email: devEmail },
        ip_address: req.ip || null,
      });

      res.json({
        session: {
          access_token: signInAttempt.data.session.access_token,
          refresh_token: signInAttempt.data.session.refresh_token,
          expires_at: signInAttempt.data.session.expires_at,
        },
        profile,
        school: null,
      });
    } catch (err) {
      console.error('Bootstrap developer error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat aktivasi akun Developer.' });
    }
  });

  // 2. Waktu server otoritatif
  app.get('/api/server-time', (_req, res) => {
    res.json(formatTimeZones(new Date()));
  });

  // 3. Unduh / lihat skrip SQL untuk panduan setup
  app.get('/api/schema-sql', (_req, res) => {
    const schemaPath = path.resolve(__dirname, 'supabase', 'schema.sql');
    if (!fs.existsSync(schemaPath)) {
      res.status(404).json({ error: 'File schema.sql tidak ditemukan.' });
      return;
    }
    const content = fs.readFileSync(schemaPath, 'utf-8');
    res.type('text/plain; charset=utf-8').send(content);
  });

  // 4. Login terpadu via username (mis. Admin@admin) atau email
  app.post('/api/auth/login', async (req, res) => {
    try {
      if (!isSupabaseServerReady() || !supabaseAnonKey) {
        res.status(503).json({
          error: 'Konfigurasi Supabase belum lengkap. Pastikan Secrets SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL, dan VITE_SUPABASE_ANON_KEY telah diisi.',
        });
        return;
      }

      const rawIdentifier = typeof req.body?.identifier === 'string' ? req.body.identifier.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!rawIdentifier || !password) {
        res.status(400).json({ error: 'Nama pengguna/email dan kata sandi wajib diisi.' });
        return;
      }

      const admin = getSupabaseAdmin();
      let resolvedEmail = '';

      if (rawIdentifier.includes('@') && rawIdentifier.toLowerCase() !== 'admin@admin') {
        resolvedEmail = rawIdentifier.toLowerCase();
      } else {
        const { data: matchedProfile } = await admin
          .from('profiles')
          .select('email, is_active')
          .ilike('username', rawIdentifier)
          .maybeSingle();

        if (matchedProfile) {
          if (!matchedProfile.is_active) {
            res.status(401).json({ error: 'Nama pengguna atau kata sandi salah.' });
            return;
          }
          resolvedEmail = matchedProfile.email;
        } else if (rawIdentifier.toLowerCase() === 'admin@admin') {
          resolvedEmail = 'admin@admin.local';
        } else {
          res.status(401).json({ error: 'Nama pengguna atau kata sandi salah.' });
          return;
        }
      }

      const authClient = getSupabaseAnonClient();
      const { data: signInData, error: signInError } = await authClient.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

      if (signInError || !signInData.session || !signInData.user) {
        res.status(401).json({ error: 'Nama pengguna atau kata sandi salah.' });
        return;
      }

      let { data: profile, error: profileError } = await admin
        .from('profiles')
        .select('id, school_id, role, username, email, full_name, nip, phone, avatar_url, is_active, must_change_password, last_login_at')
        .eq('id', signInData.user.id)
        .maybeSingle();

      // Auto-tautkan profil Developer pertama jika user Supabase Auth sudah terverifikasi
      if (!profile && (resolvedEmail === 'ian.bandaesse24@gmail.com' || resolvedEmail === 'admin@admin.local')) {
        const { count: existingDevCount } = await admin
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'developer');

        if ((existingDevCount ?? 0) === 0) {
          const { data: insertedProfile, error: insertError } = await admin
            .from('profiles')
            .insert({
              id: signInData.user.id,
              school_id: null,
              role: 'developer',
              username: resolvedEmail === 'admin@admin.local' ? 'Admin@admin' : resolvedEmail,
              email: resolvedEmail,
              full_name: 'Developer Utama',
              is_active: true,
              must_change_password: true,
            })
            .select('id, school_id, role, username, email, full_name, nip, phone, avatar_url, is_active, must_change_password, last_login_at')
            .single();

          if (!insertError && insertedProfile) {
            profile = insertedProfile;
            profileError = null;
          }
        }
      }

      if (profileError || !profile) {
        res.status(409).json({
          error: 'Akun Auth ditemukan, namun profil di tabel public.profiles belum dibuat. Jalankan langkah 8 pada skrip SQL untuk mendaftarkan profil Developer.',
        });
        return;
      }

      if (!profile.is_active) {
        res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi administrator.' });
        return;
      }

      let school = null;
      if (profile.school_id) {
        const { data: schoolData } = await admin
          .from('schools')
          .select('id, name, npsn, timezone, is_active')
          .eq('id', profile.school_id)
          .maybeSingle();

        if (!schoolData || !schoolData.is_active) {
          res.status(403).json({ error: 'Sekolah terkait akun Anda sedang dinonaktifkan.' });
          return;
        }
        school = schoolData;
      }

      const nowIso = new Date().toISOString();
      await admin.from('profiles').update({ last_login_at: nowIso }).eq('id', profile.id);

      await admin.from('activity_logs').insert({
        school_id: profile.school_id,
        actor_id: profile.id,
        actor_username: profile.username,
        actor_role: profile.role,
        action: 'login',
        entity_type: 'auth',
        entity_id: profile.id,
        details: { method: rawIdentifier.toLowerCase() === 'admin@admin' ? 'username_admin' : 'password' },
        ip_address: req.ip || null,
      });

      res.json({
        session: {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
          expires_at: signInData.session.expires_at,
        },
        profile: { ...profile, last_login_at: nowIso },
        school,
      });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Gagal memproses login. Periksa koneksi server dan Supabase.' });
    }
  });

  // 5. Profil pengguna saat ini
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      profile: req.authUser!.profile,
      school: req.authUser!.school,
      serverTime: formatTimeZones(new Date()),
    });
  });

  // 6. Ganti kata sandi (wajib saat login pertama maupun sukarela)
  app.post('/api/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword || !newPassword) {
        res.status(400).json({ error: 'Kata sandi saat ini dan kata sandi baru wajib diisi.' });
        return;
      }

      if (newPassword.length < 8) {
        res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
        return;
      }

      if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
        res.status(400).json({
          error: 'Kata sandi baru harus mengandung kombinasi huruf besar, huruf kecil, dan angka.',
        });
        return;
      }

      if (newPassword === currentPassword) {
        res.status(400).json({ error: 'Kata sandi baru harus berbeda dari kata sandi saat ini.' });
        return;
      }

      const user = req.authUser!;
      const verifyClient = getSupabaseAnonClient();
      const { error: verifyError } = await verifyClient.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });

      if (verifyError) {
        res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
        return;
      }

      const admin = getSupabaseAdmin();
      const { error: updateAuthError } = await admin.auth.admin.updateUserById(user.id, {
        password: newPassword,
      });

      if (updateAuthError) {
        res.status(400).json({ error: `Gagal memperbarui kata sandi: ${updateAuthError.message}` });
        return;
      }

      const { data: updatedProfile, error: updateProfileError } = await admin
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', user.id)
        .select('id, school_id, role, username, email, full_name, nip, phone, avatar_url, is_active, must_change_password, last_login_at')
        .single();

      if (updateProfileError) {
        res.status(500).json({ error: 'Kata sandi diubah, namun gagal memperbarui status profil.' });
        return;
      }

      await admin.from('activity_logs').insert({
        school_id: user.profile.school_id,
        actor_id: user.id,
        actor_username: user.profile.username,
        actor_role: user.profile.role,
        action: 'change_password',
        entity_type: 'profiles',
        entity_id: user.id,
        details: { was_forced: user.profile.must_change_password },
        ip_address: req.ip || null,
      });

      // Berikan sesi baru dengan password terbaru agar token tetap sinkron
      const { data: refreshed } = await verifyClient.auth.signInWithPassword({
        email: user.email,
        password: newPassword,
      });

      res.json({
        ok: true,
        profile: updatedProfile,
        session: refreshed.session
          ? {
              access_token: refreshed.session.access_token,
              refresh_token: refreshed.session.refresh_token,
              expires_at: refreshed.session.expires_at,
            }
          : null,
      });
    } catch (err) {
      console.error('Change password error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan saat mengganti kata sandi.' });
    }
  });

  // 7. Uji isolasi RLS & hak akses peran secara langsung (untuk verifikasi Tahap 1)
  app.get('/api/auth/verify-rls', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.authUser!;
      const scopedClient = getSupabaseAnonClient(user.accessToken);

      const [profilesRes, schoolsRes, secretsRes] = await Promise.all([
        scopedClient.from('profiles').select('id', { count: 'exact', head: true }),
        scopedClient.from('schools').select('id', { count: 'exact', head: true }),
        scopedClient.from('school_qr_secrets').select('school_id', { count: 'exact', head: true }),
      ]);

      res.json({
        role: user.profile.role,
        schoolId: user.profile.school_id,
        visibleProfilesCount: profilesRes.count ?? 0,
        visibleSchoolsCount: schoolsRes.count ?? 0,
        qrSecretsBlockedForClient: (secretsRes.count ?? 0) === 0,
        checkedAt: formatTimeZones(new Date()),
      });
    } catch (err) {
      console.error('RLS check error:', err);
      res.status(500).json({ error: 'Gagal menguji kebijakan RLS.' });
    }
  });

  // Frontend Vite / Static handler
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan pada http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
