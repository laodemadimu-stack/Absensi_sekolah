import { useCallback, useEffect, useState } from 'react';
import { DashboardShell } from './components/DashboardShell';
import { ForcePasswordChangeView } from './components/ForcePasswordChangeView';
import { LoginView } from './components/LoginView';
import { SetupGuideDrawer } from './components/SetupGuideDrawer';
import { getSupabaseClient } from './lib/supabase';
import type { HealthStatus, SchoolSummary, ServerTimePayload, UserProfile } from './types/auth';

function formatFromEpoch(epochMs: number): ServerTimePayload {
  const now = new Date(epochMs);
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
    epochMs,
    wib: formatInTz('Asia/Jakarta'),
    wita: formatInTz('Asia/Makassar'),
    wit: formatInTz('Asia/Jayapura'),
  };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [serverTime, setServerTime] = useState<ServerTimePayload | null>(null);

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [school, setSchool] = useState<SchoolSummary | null>(null);
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);

  const hydrateSession = useCallback(async (token: string) => {
    const response = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      return false;
    }
    const data = await response.json();
    setAccessToken(token);
    setProfile(data.profile);
    setSchool(data.school);
    if (data.serverTime?.epochMs) {
      setServerOffsetMs(data.serverTime.epochMs - Date.now());
      setServerTime(data.serverTime);
    }
    return true;
  }, []);

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const healthRes = await fetch('/api/health');
        if (healthRes.ok) {
          const healthData: HealthStatus = await healthRes.json();
          if (mounted) {
            setHealth(healthData);
            const offset = healthData.serverTime.epochMs - Date.now();
            setServerOffsetMs(offset);
            setServerTime(healthData.serverTime);
          }
        }

        const supabase = getSupabaseClient();
        if (supabase) {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          if (token && mounted) {
            const ok = await hydrateSession(token);
            if (!ok) {
              await supabase.auth.signOut();
            }
          }
        }
      } catch {
        // Handled cleanly via unconfigured / logged-out state
      } finally {
        if (mounted) {
          setBooting(false);
        }
      }
    }

    init();
    return () => {
      mounted = false;
    };
  }, [hydrateSession]);

  // Sinkronkan jam tampilan dari selisih waktu server otoritatif
  useEffect(() => {
    const timer = window.setInterval(() => {
      setServerTime(formatFromEpoch(Date.now() + serverOffsetMs));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [serverOffsetMs]);

  const handleLogout = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAccessToken(null);
    setProfile(null);
    setSchool(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <>
      {!accessToken || !profile ? (
        <LoginView
          health={health}
          serverTime={serverTime}
          onOpenSetupGuide={() => setSetupGuideOpen(true)}
          onLoginSuccess={({ accessToken: token, profile: nextProfile, school: nextSchool }) => {
            setAccessToken(token);
            setProfile(nextProfile);
            setSchool(nextSchool);
          }}
        />
      ) : profile.must_change_password ? (
        <ForcePasswordChangeView
          accessToken={accessToken}
          profile={profile}
          onSuccess={(updatedProfile, newToken) => {
            setProfile(updatedProfile);
            if (newToken) {
              setAccessToken(newToken);
            }
          }}
          onLogout={handleLogout}
        />
      ) : (
        <DashboardShell
          accessToken={accessToken}
          profile={profile}
          school={school}
          serverTime={serverTime}
          onProfileUpdated={(updatedProfile, newToken) => {
            setProfile(updatedProfile);
            if (newToken) {
              setAccessToken(newToken);
            }
          }}
          onOpenSetupGuide={() => setSetupGuideOpen(true)}
          onLogout={handleLogout}
        />
      )}

      <SetupGuideDrawer
        open={setupGuideOpen}
        onClose={() => setSetupGuideOpen(false)}
        health={health}
      />
    </>
  );
}
