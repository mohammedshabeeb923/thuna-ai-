import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LogOut,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Menu,
  Power,
  AlertOctagon,
  PhoneCall,
  MapPin,
  Ambulance,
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
  triggerEmergencyIncident,
  updateEmergencyStatus,
} from '@/services/thunaApi';
import { playChime } from '@/services/browserSpeech';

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

  // Side Hamburger Drawer & Admin Reset Modal
  const [menuOpen, setMenuOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState('');

  // Role-Scoped Global Emergency / Fall / Problem Alert Pop-Up (Family & Responder)
  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<string[]>(() => {
    try {
      const raw = window.sessionStorage.getItem('thuna_dismissed_popups');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [popupActionBusy, setPopupActionBusy] = useState(false);
  const chimedPopupKeysRef = useRef<Set<string>>(new Set());

  const dismissAlertKey = useCallback((key: string) => {
    setDismissedAlertKeys((prev) => {
      const next = prev.includes(key) ? prev : [...prev, key];
      try {
        window.sessionStorage.setItem('thuna_dismissed_popups', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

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
    try {
      window.sessionStorage.removeItem('thuna_senior_greeted');
    } catch {
      // Ignore storage error
    }
  };

  const activePopupAlert = useMemo(() => {
    if (!currentUser || !snapshot) return null;
    if (currentUser.role !== 'family' && currentUser.role !== 'responder') return null;

    const activeInc = snapshot.incidents.find((inc) => inc.status === 'active');
    if (activeInc) {
      const key = `inc:${currentUser.role}:${activeInc.id}`;
      if (!dismissedAlertKeys.includes(key)) {
        return {
          key,
          type: 'incident' as const,
          incident: activeInc,
          badge:
            activeInc.incident_type === 'fall_unanswered'
              ? 'UNANSWERED FALL ALERT'
              : 'URGENT EMERGENCY SOS',
          title:
            activeInc.incident_type === 'fall_unanswered'
              ? `Fall Escalation: ${snapshot.seniorProfile.full_name}`
              : `Emergency SOS: ${snapshot.seniorProfile.full_name}`,
          body: activeInc.summary,
          location: activeInc.location_note || snapshot.seniorProfile.location_label,
          latitude: activeInc.latitude,
          longitude: activeInc.longitude,
        };
      }
    }

    if (currentUser.role === 'family') {
      const nowMs = Date.now();
      const urgentNotif = snapshot.notifications.find((n) => {
        if (n.target_role !== 'family' && n.target_role !== 'all') return false;
        const isProblem =
          n.category === 'fall_alert' ||
          n.category === 'ambient_voice' ||
          n.category === 'fraud' ||
          (n.category === 'pill_dispenser' && n.title.toLowerCase().includes('missed')) ||
          (n.category === 'checkin' &&
            `${n.title} ${n.body}`.toLowerCase().includes('help'));
        if (!isProblem) return false;
        const createdMs = Date.parse(n.created_at);
        if (Number.isNaN(createdMs) || nowMs - createdMs > 600000) return false;
        return !dismissedAlertKeys.includes(`notif:${n.id}`);
      });

      if (urgentNotif) {
        return {
          key: `notif:${urgentNotif.id}`,
          type: 'problem' as const,
          badge:
            urgentNotif.category === 'fall_alert'
              ? 'FALL DETECTION ALERT'
              : urgentNotif.category === 'ambient_voice'
              ? 'AMBIENT VOICE THREAT'
              : urgentNotif.category === 'fraud'
              ? 'SCAM / FRAUD ALERT'
              : urgentNotif.category === 'pill_dispenser'
              ? 'MISSED MEDICATION'
              : 'URGENT HELP REQUEST',
          title: urgentNotif.title,
          body: urgentNotif.body,
          location: snapshot.seniorProfile.location_label,
          latitude: snapshot.seniorProfile.latitude,
          longitude: snapshot.seniorProfile.longitude,
        };
      }
    }

    return null;
  }, [currentUser, snapshot, dismissedAlertKeys]);

  useEffect(() => {
    if (!activePopupAlert) return;
    if (!chimedPopupKeysRef.current.has(activePopupAlert.key)) {
      chimedPopupKeysRef.current.add(activePopupAlert.key);
      playChime('alert');
    }
  }, [activePopupAlert]);

  const handleResponderQuickAccept = async (incidentId: string, key: string) => {
    if (!currentUser) return;
    setPopupActionBusy(true);
    try {
      const res = await updateEmergencyStatus(incidentId, {
        status: 'accepted',
        actorRole: 'responder',
        actorId: currentUser.id,
        actorName: currentUser.full_name,
      });
      setSnapshot(res.snapshot);
      dismissAlertKey(key);
      showNotice('Emergency accepted from alert popup.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to accept emergency', true);
    } finally {
      setPopupActionBusy(false);
    }
  };

  const handleFamilyDispatchResponder = async (title: string, body: string, key: string) => {
    if (!snapshot) return;
    setPopupActionBusy(true);
    try {
      const isFall = `${title} ${body}`.toLowerCase().includes('fall');
      const res = await triggerEmergencyIncident({
        incidentType: isFall ? 'fall_unanswered' : 'sos',
        summary: `Family (${currentUser?.full_name || 'Rahul'}) dispatched Community Responder: ${title}`,
        latitude: snapshot.seniorProfile.latitude,
        longitude: snapshot.seniorProfile.longitude,
        locationNote: snapshot.seniorProfile.location_label,
        isDemoSimulated: false,
      });
      if (res.snapshot) {
        setSnapshot(res.snapshot);
      }
      dismissAlertKey(key);
      showNotice(`Community Responder (${snapshot.responderProfile.full_name}) alerted immediately!`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to alert responder', true);
    } finally {
      setPopupActionBusy(false);
    }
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
      {/* Ultra-Clean Monochrome Header with Side Hamburger */}
      <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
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

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-[#0A0A0A] hover:bg-zinc-100 transition cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main Role-Specific Experience */}
      <main className="flex-1 px-4 py-6 sm:py-8 bg-zinc-50/50">
        {snapshot && currentUser?.role === 'senior' && (
          <SeniorApp snapshot={snapshot} onSnapshotUpdate={setSnapshot} onNotify={showNotice} />
        )}
        {snapshot && currentUser?.role === 'family' && (
          <FamilyDashboard
            snapshot={snapshot}
            onSnapshotUpdate={setSnapshot}
            onNotify={showNotice}
          />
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

      {/* Side Hamburger Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setMenuOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="animate-enter flex h-full w-72 max-w-[85vw] flex-col justify-between border-l border-zinc-200 bg-white p-5 shadow-2xl"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
                <div className="flex items-center gap-2.5">
                  <ThunaLogo size={32} />
                  <div>
                    <div className="text-sm font-extrabold font-malayalam">THUNA AI (തുണ)</div>
                    <div className="text-[11px] text-zinc-500 capitalize">
                      {currentUser?.role} Account
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close menu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-zinc-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-1">
                <div className="font-bold text-[#0A0A0A]">{currentUser?.full_name}</div>
                <div className="text-zinc-500 break-all">{currentUser?.email}</div>
                <Badge variant="muted" className="mt-1">
                  {snapshot?.backendMode === 'supabase'
                    ? 'Supabase Cloud Live'
                    : 'SQLite Persistent Mode'}
                </Badge>
              </div>

              <nav className="space-y-2">
                {currentUser?.role === 'senior' && (
                  <Button
                    variant="default"
                    className="w-full justify-start min-h-[44px]"
                    onClick={() => {
                      setMenuOpen(false);
                      window.dispatchEvent(new CustomEvent('thuna:open-assist'));
                    }}
                  >
                    <Power className="h-4 w-4" />
                    Pop-Up Voice Assist (Alt+A)
                  </Button>
                )}

                <Button
                  variant="outline"
                  className="w-full justify-start min-h-[44px]"
                  onClick={() => {
                    setMenuOpen(false);
                    refreshData();
                    showNotice('Synced latest records.');
                  }}
                >
                  <RefreshCw className="h-4 w-4" />
                  Sync Latest Data
                </Button>

                <Button
                  variant="outline"
                  className="w-full justify-start min-h-[44px]"
                  onClick={() => {
                    setMenuOpen(false);
                    handleLogout();
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Switch Account
                </Button>

                <Button
                  variant="outline"
                  className="w-full justify-start min-h-[44px] text-red-700 hover:bg-red-50 hover:text-red-800"
                  onClick={() => {
                    setMenuOpen(false);
                    setResetModalOpen(true);
                  }}
                >
                  <RotateCcw className="h-4 w-4" />
                  Admin Demo Reset
                </Button>
              </nav>
            </div>

            <p className="text-[11px] text-zinc-400 border-t border-zinc-100 pt-3">
              THUNA AI — Prevent. Protect. Respond. Reassure.
            </p>
          </aside>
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

      {/* Global Urgent Emergency / Fall / Problem Pop-Up Modal (Family & Responder) */}
      {activePopupAlert && snapshot && currentUser && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="animate-enter w-full max-w-md rounded-2xl border-2 border-red-600 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <AlertOctagon className="h-5 w-5 text-red-600 animate-pulse shrink-0" />
                  <Badge variant="danger">{activePopupAlert.badge}</Badge>
                </div>
                <h2 className="text-xl font-extrabold text-[#0A0A0A] leading-snug">
                  {activePopupAlert.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => dismissAlertKey(activePopupAlert.key)}
                aria-label="Dismiss urgent popup"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-zinc-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 space-y-2 text-xs sm:text-sm text-zinc-800">
              <p className="font-semibold text-[#0A0A0A]">{activePopupAlert.body}</p>
              <p className="flex items-center gap-1.5 text-xs text-zinc-700">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-red-600" />
                <span>{activePopupAlert.location}</span>
              </p>
              {typeof activePopupAlert.latitude === 'number' &&
                typeof activePopupAlert.longitude === 'number' && (
                  <a
                    href={`https://maps.google.com/?q=${activePopupAlert.latitude},${activePopupAlert.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs font-bold text-red-700 underline"
                  >
                    Open Live GPS in Google Maps
                  </a>
                )}
            </div>

            {currentUser.role === 'family' && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#0A0A0A] flex items-center gap-1.5">
                    <Ambulance className="h-4 w-4 shrink-0" />
                    Nearest Responder: {snapshot.responderProfile.full_name}
                  </span>
                  <Badge variant={snapshot.responderProfile.responder_available ? 'safe' : 'muted'}>
                    {snapshot.responderProfile.responder_available ? 'On-Call Nearby' : 'Off-Duty'}
                  </Badge>
                </div>
                <p className="text-[11px] text-zinc-600">
                  {snapshot.responderProfile.responder_unit} • {snapshot.responderProfile.location_label}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {currentUser.role === 'responder' &&
              activePopupAlert.type === 'incident' &&
              activePopupAlert.incident ? (
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <Button
                    variant="danger"
                    className="min-h-[48px] flex-1 font-bold"
                    disabled={popupActionBusy}
                    onClick={() =>
                      handleResponderQuickAccept(activePopupAlert.incident!.id, activePopupAlert.key)
                    }
                  >
                    {popupActionBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Accept &amp; Dispatch Now
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-[48px] sm:min-w-[120px]"
                    onClick={() => dismissAlertKey(activePopupAlert.key)}
                  >
                    Acknowledge
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <a
                      href={`tel:${snapshot.responderProfile.phone}`}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 transition-colors"
                    >
                      <PhoneCall className="h-4 w-4 shrink-0" />
                      <span>Call Responder ({snapshot.responderProfile.full_name})</span>
                    </a>
                    {!snapshot.incidents.some((inc) =>
                      ['active', 'accepted', 'responding', 'arrived'].includes(inc.status)
                    ) && (
                      <Button
                        variant="danger"
                        className="min-h-[48px] flex-1 font-bold"
                        disabled={popupActionBusy}
                        onClick={() =>
                          handleFamilyDispatchResponder(
                            activePopupAlert.title,
                            activePopupAlert.body,
                            activePopupAlert.key
                          )
                        }
                      >
                        {popupActionBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ambulance className="h-4 w-4 shrink-0" />}
                        <span>Dispatch Responder Now</span>
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <a
                      href={`tel:${snapshot.seniorProfile.phone}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 transition-colors"
                    >
                      <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                      <span>Call {snapshot.seniorProfile.full_name}</span>
                    </a>
                    <Button
                      variant="outline"
                      className="min-h-[44px] sm:min-w-[120px]"
                      onClick={() => dismissAlertKey(activePopupAlert.key)}
                    >
                      Acknowledge
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
