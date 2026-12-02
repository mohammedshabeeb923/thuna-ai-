import React, { useCallback, useEffect, useState } from 'react';
import {
  LogOut,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { ThunaLogo } from '@/components/ThunaLogo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { LoginScreen } from '@/components/LoginScreen';
import { SeniorApp } from '@/components/SeniorApp';
import { FamilyDashboard } from '@/components/FamilyDashboard';
import { ResponderDashboard } from '@/components/ResponderDashboard';
import type { Profile, ThunaWorkspaceSnapshot } from '@/types/thuna';
import {
  adminResetDemo,
  fetchWorkspaceSnapshot,
  subscribeRealtimeUpdates,
} from '@/services/thunaApi';

const SESSION_STORAGE_KEY = 'thuna_mvp_logged_in_user';

export default function App() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Profile) : null;
    } catch {
      return null;
    }
  });

  const [snapshot, setSnapshot] = useState<ThunaWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  // Admin Reset Modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');

  const showNotice = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3400);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const data = await fetchWorkspaceSnapshot();
      setSnapshot(data);
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach THUNA database');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
    const unsubscribe = subscribeRealtimeUpdates(() => {
      refreshData();
    });
    return unsubscribe;
  }, [refreshData]);

  const handleLogin = (profile: Profile) => {
    setCurrentUser(profile);
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
    refreshData();
  };

  const handleLogout = () => {
    setCurrentUser(null);
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  };

  const handleAdminReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetBusy(true);
    try {
      const res = await adminResetDemo(adminPin.trim());
      setSnapshot(res.snapshot);
      setResetModalOpen(false);
      setAdminPin('');
      showNotice('Administrator demo dataset reset successfully.');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetBusy(false);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="min-h-screen bg-white text-[#0A0A0A] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-semibold">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading THUNA AI...
        </div>
      </div>
    );
  }

  if (loadError && !snapshot) {
    return (
      <div className="min-h-screen bg-white text-[#0A0A0A] flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-zinc-200 p-6 text-center space-y-4">
          <AlertCircle className="h-8 w-8 text-red-600 mx-auto" />
          <h2 className="text-lg font-bold">Database Server Offline</h2>
          <p className="text-sm text-zinc-600">{loadError}</p>
          <Button onClick={refreshData}>
            <RefreshCw className="h-4 w-4" />
            Retry Connection
          </Button>
        </div>
      </div>
    );
  }

  if (!currentUser && snapshot) {
    return <LoginScreen backendMode={snapshot.backendMode} onLoginSuccess={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-white text-[#0A0A0A] flex flex-col">
      {/* Crisp Monochrome Header */}
      <header className="sm:sticky sm:top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <ThunaLogo size={36} className="shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold tracking-tight font-malayalam truncate">
                    THUNA AI (തുണ)
                  </span>
                  <Badge variant="default" className="uppercase shrink-0">
                    {currentUser?.role}
                  </Badge>
                </div>
                <p className="text-xs text-zinc-500 truncate">
                  {currentUser?.full_name} •{' '}
                  {snapshot?.backendMode === 'supabase' ? 'Supabase Live' : 'SQLite Mode'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" className="min-h-[40px] px-2.5" onClick={refreshData}>
              <RefreshCw className="h-3.5 w-3.5 shrink-0" />
              <span>Sync</span>
            </Button>
            <Button variant="outline" size="sm" className="min-h-[40px] px-2.5" onClick={() => setResetModalOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Reset</span>
              <span className="hidden sm:inline">Admin Reset</span>
            </Button>
            <Button variant="default" size="sm" className="min-h-[40px] px-2.5" onClick={handleLogout}>
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Switch</span>
              <span className="hidden sm:inline">Switch Account</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Role-Specific Experience */}
      <main className="flex-1 px-4 py-6 sm:py-8 bg-zinc-50/50">
        {snapshot && currentUser?.role === 'senior' && (
          <SeniorApp snapshot={snapshot} onSnapshotUpdate={setSnapshot} onNotify={showNotice} />
        )}
        {snapshot && currentUser?.role === 'family' && (
          <FamilyDashboard snapshot={snapshot} />
        )}
        {snapshot && currentUser?.role === 'responder' && (
          <ResponderDashboard
            snapshot={snapshot}
            onSnapshotUpdate={setSnapshot}
            onNotify={showNotice}
          />
        )}
      </main>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`animate-enter fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg ${
            toast.isError
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-zinc-800 bg-[#0A0A0A] text-white'
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Admin-Only Demo Reset Modal */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Administrator Demo Reset</h3>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="rounded-lg p-1 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-600">
              Restricted to administrators during hackathon setup. Enter Admin PIN (
              <code className="font-mono font-bold">THUNA-ADMIN-2026</code>) to restore initial demo records.
            </p>
            <form onSubmit={handleAdminReset} className="space-y-3">
              <Input
                type="password"
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Enter Admin PIN"
              />
              {resetError && <p className="text-xs font-medium text-red-600">{resetError}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setResetModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="danger" disabled={resetBusy || !adminPin.trim()}>
                  {resetBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Confirm Reset
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
