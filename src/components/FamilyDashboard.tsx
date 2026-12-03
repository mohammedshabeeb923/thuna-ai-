import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  HeartPulse,
  Pill,
  Activity,
  Home,
  Bell,
  Clock,
  Radio,
  PhoneCall,
  MessageSquare,
  Send,
  Loader2,
  Ambulance,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { IncidentTimeline, formatDateTime } from '@/components/IncidentTimeline';
import type { ThunaWorkspaceSnapshot } from '@/types/thuna';
import {
  getWhatsAppConfig,
  saveWhatsAppConfig,
  sendTestWhatsApp,
  triggerEmergencyIncident,
  type WhatsAppConfigStatus,
} from '@/services/thunaApi';

export function FamilyDashboard({
  snapshot,
  onSnapshotUpdate,
  onNotify,
}: {
  snapshot: ThunaWorkspaceSnapshot;
  onSnapshotUpdate?: (next: ThunaWorkspaceSnapshot) => void;
  onNotify?: (msg: string, isError?: boolean) => void;
}) {
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [waConfig, setWaConfig] = useState<WhatsAppConfigStatus | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [waApiKey, setWaApiKey] = useState('');
  const [waEnabled, setWaEnabled] = useState(true);
  const [waBusy, setWaBusy] = useState(false);
  const [waFeedback, setWaFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    getWhatsAppConfig()
      .then((cfg) => {
        if (!active) return;
        setWaConfig(cfg);
        setWaPhone(cfg.phone || '');
        setWaEnabled(cfg.enabled);
      })
      .catch(() => {
        // Backend WhatsApp relay optional in offline mode
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveWhatsApp() {
    setWaBusy(true);
    setWaFeedback(null);
    try {
      const saved = await saveWhatsAppConfig({
        phone: waPhone,
        apiKey: waApiKey || undefined,
        enabled: waEnabled,
      });
      setWaConfig(saved);
      setWaPhone(saved.phone);
      setWaApiKey('');
      setWaFeedback({
        ok: true,
        text: saved.configured
          ? `Saved! Emergency alerts will be sent via CallMeBot to ${saved.phone}.`
          : 'Phone/enabled preference saved. Enter your CallMeBot API key to activate sending.',
      });
    } catch (err) {
      setWaFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to save CallMeBot settings',
      });
    } finally {
      setWaBusy(false);
    }
  }

  async function handleTestWhatsApp() {
    setWaBusy(true);
    setWaFeedback(null);
    try {
      const res = await sendTestWhatsApp({
        phone: waPhone || undefined,
        apiKey: waApiKey || undefined,
      });
      setWaConfig(res.config);
      setWaApiKey('');
      setWaFeedback({
        ok: res.ok,
        text: res.ok
          ? `Test WhatsApp alert delivered to ${res.config.phone}!`
          : res.detail || res.reason || 'CallMeBot did not confirm delivery.',
      });
    } catch (err) {
      setWaFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not send test WhatsApp message',
      });
    } finally {
      setWaBusy(false);
    }
  }
  const activeIncidents = snapshot.incidents.filter((i) =>
    ['active', 'accepted', 'responding', 'arrived'].includes(i.status)
  );
  const fallIncidents = snapshot.incidents.filter((i) => i.incident_type === 'fall_unanswered');
  const latestCheckin = snapshot.checkins[0];
  const latestFall = snapshot.fallAssessments[0];
  const latestHome = snapshot.homeSafetyAssessments[0];
  const ambientNotifications = snapshot.notifications.filter(
    (n) => n.category === 'ambient_voice'
  );
  const ambientReports = snapshot.fraudReports.filter(
    (r) => r.category.startsWith('Ambient Voice') || r.raw_content.startsWith('[Ambient Voice')
  );
  const latestAmbientNotif = ambientNotifications[0];
  const latestAmbientReport = ambientReports[0];

  async function handleQuickDispatchResponder(reason = 'Family requested urgent Community Responder assistance') {
    setDispatchBusy(true);
    try {
      const res = await triggerEmergencyIncident({
        incidentType: 'sos',
        summary: reason,
        latitude: snapshot.seniorProfile.latitude,
        longitude: snapshot.seniorProfile.longitude,
        locationNote: snapshot.seniorProfile.location_label,
        isDemoSimulated: false,
      });
      if (res.snapshot) {
        onSnapshotUpdate?.(res.snapshot);
      }
      onNotify?.(`Community Responder (${snapshot.responderProfile.full_name}) alerted immediately!`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to alert responder', true);
    } finally {
      setDispatchBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Family Monitoring • {snapshot.familyProfile.full_name} • Dubai Marina, UAE
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0A0A0A]">
            {snapshot.seniorProfile.full_name} — {snapshot.seniorProfile.location_label}
          </h1>
        </div>
        {activeIncidents.length > 0 ? (
          <Badge variant="danger" className="text-sm px-3.5 py-1">
            ACTIVE EMERGENCY ({activeIncidents[0].status.toUpperCase()})
          </Badge>
        ) : (
          <Badge variant="safe" className="text-sm px-3.5 py-1">
            <ShieldCheck className="h-4 w-4" />
            Parent Safe
          </Badge>
        )}
      </div>

      {/* Urgent Ambient Voice Suspicion Alert Banner */}
      {(latestAmbientNotif || latestAmbientReport) && (
        <Card className="border-2 border-red-600 bg-red-50/40">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Radio className="h-4 w-4 text-red-600 animate-pulse shrink-0" />
                <span className="text-sm font-extrabold text-[#0A0A0A]">
                  {latestAmbientNotif?.title || 'Ambient Voice Suspicion Alert'}
                </span>
                <Badge variant="danger">Ambient Audio</Badge>
                <span className="text-[11px] text-zinc-500">
                  {formatDateTime(
                    latestAmbientNotif?.created_at || latestAmbientReport?.created_at || ''
                  )}
                </span>
              </div>
              <p className="text-xs text-zinc-800 break-words">
                {latestAmbientNotif?.body || latestAmbientReport?.explanation}
              </p>
              {latestAmbientReport?.raw_content && (
                <p className="text-xs italic text-zinc-600 break-words">
                  Transcript: {latestAmbientReport.raw_content}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
              <a
                href={`tel:${snapshot.responderProfile.phone}`}
                className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-700 transition-colors"
              >
                <Ambulance className="h-4 w-4 shrink-0" />
                <span>Call Responder</span>
              </a>
              <a
                href={`tel:${snapshot.seniorProfile.phone}`}
                className="inline-flex min-h-[44px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0A0A0A] px-4 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 transition-colors"
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span>Call {snapshot.seniorProfile.full_name} Now</span>
              </a>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Parent Safety Status</CardDescription>
            <CardTitle className="text-lg flex items-center gap-2">
              <HeartPulse className="h-4 w-4" />
              {activeIncidents.length > 0 ? 'Emergency Active' : 'Normal / Safe'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {activeIncidents.length > 0
              ? `Current stage: ${activeIncidents[0].status}`
              : 'No active SOS or fall escalations'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Last Check-In</CardDescription>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-4 w-4" />
              {latestCheckin ? formatDateTime(latestCheckin.created_at) : 'No check-in yet'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {latestCheckin ? latestCheckin.note : 'Waiting for daily check-in'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Fraud Incidents</CardDescription>
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" />
              {snapshot.fraudReports.length} Logged
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {snapshot.fraudReports.filter((r) => r.risk_level === 'High Risk').length} High Risk detected
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Fall Risk &amp; Alerts</CardDescription>
            <CardTitle className="text-lg flex items-center gap-2">
              <Activity className="h-4 w-4" />
              {latestFall ? `${latestFall.risk_level} (${latestFall.risk_score}/100)` : 'Not assessed'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-zinc-500">
            {fallIncidents.length} fall alert escalation(s) recorded
          </CardContent>
        </Card>
      </div>

      {/* Contact Community Responder Immediately */}
      <Card className="border-zinc-300">
        <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Ambulance className="h-4 w-4 text-[#0A0A0A] shrink-0" />
              <span className="text-sm font-extrabold text-[#0A0A0A]">
                Rapid Community Responder • {snapshot.responderProfile.full_name}
              </span>
              <Badge variant={snapshot.responderProfile.responder_available ? 'safe' : 'muted'}>
                {snapshot.responderProfile.responder_available ? 'On-Call Nearby' : 'Off-Duty'}
              </Badge>
            </div>
            <p className="text-xs text-zinc-600">
              {snapshot.responderProfile.responder_unit} • {snapshot.responderProfile.location_label}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto shrink-0">
            <a
              href={`tel:${snapshot.responderProfile.phone}`}
              className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#0A0A0A] px-4 py-2.5 text-xs font-bold text-white hover:bg-zinc-800 transition-colors"
            >
              <PhoneCall className="h-4 w-4 shrink-0" />
              <span>Call Responder ({snapshot.responderProfile.phone})</span>
            </a>
            {activeIncidents.length > 0 ? (
              <Badge variant="danger" className="min-h-[44px] px-3.5 justify-center text-xs">
                Responder Alerted • {activeIncidents[0].status.toUpperCase()}
              </Badge>
            ) : (
              <Button
                variant="danger"
                className="min-h-[44px] w-full sm:w-auto"
                disabled={dispatchBusy}
                onClick={() => handleQuickDispatchResponder()}
              >
                {dispatchBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ambulance className="h-4 w-4" />}
                <span>Dispatch Responder Now</span>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Active Emergency Alerts & Full Timelines */}
      <Card className={activeIncidents.length > 0 ? 'border-2 border-red-600' : ''}>
        <CardHeader>
          <CardTitle>Emergency Alerts &amp; Incident Timelines</CardTitle>
          <CardDescription>
            Real-time updates from Senior SOS, unanswered Fall Sensor escalations, and Community Responders
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {snapshot.incidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
              No emergency incidents recorded.
            </div>
          ) : (
            snapshot.incidents.map((inc) => <IncidentTimeline key={inc.id} incident={inc} />)
          )}
        </CardContent>
      </Card>

      {/* Fraud Incidents + Medication Acknowledgement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" />
              Fraud Incidents
            </CardTitle>
            <CardDescription>Scam messages &amp; screenshots checked by Senior</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.fraudReports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                No fraud checks submitted yet.
              </div>
            ) : (
              snapshot.fraudReports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-zinc-200 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-[#0A0A0A]">{rep.category}</span>
                      {(rep.category.startsWith('Ambient Voice') ||
                        rep.raw_content.startsWith('[Ambient Voice')) && (
                        <Badge variant="outline" className="text-[10px]">
                          <Radio className="h-3 w-3" />
                          Ambient Audio
                        </Badge>
                      )}
                    </div>
                    <Badge
                      variant={
                        rep.risk_level === 'High Risk'
                          ? 'danger'
                          : rep.risk_level === 'Suspicious'
                          ? 'warning'
                          : 'safe'
                      }
                    >
                      {rep.risk_level} ({rep.risk_score}/100)
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-600">{rep.explanation}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>{rep.notified_family ? 'Family Notified' : 'Saved in log'}</span>
                    <span>{formatDateTime(rep.created_at)}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Pill className="h-4 w-4" />
              Medication Acknowledgement
            </CardTitle>
            <CardDescription>Scheduled doses and recent parent acknowledgements</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.medicationLogs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                No medication logs yet.
              </div>
            ) : (
              snapshot.medicationLogs.slice(0, 8).map((log) => {
                const isDispenser = (log.note || '').includes('Smart Pill Dispenser');
                return (
                  <div
                    key={log.id}
                    className="rounded-xl border border-zinc-200 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-[#0A0A0A]">
                          {log.medication_name || 'Medication'}
                        </p>
                        {isDispenser && <Badge variant="default">Smart Dispenser</Badge>}
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">{log.note}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge
                        variant={
                          log.status === 'taken'
                            ? 'safe'
                            : log.status === 'skipped'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {log.status.toUpperCase()}
                      </Badge>
                      <div className="text-[11px] text-zinc-500 mt-1">{formatDateTime(log.logged_at)}</div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Fall-Risk Assessment + Home Safety + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Home className="h-4 w-4" />
              Fall-Risk &amp; Home Safety Assessments
            </CardTitle>
            <CardDescription>Latest prevention findings and recommendations</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!latestFall && !latestHome && (
              <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                No fall-risk or home safety assessments submitted yet.
              </div>
            )}

            {latestFall ? (
              <div className="rounded-xl border border-zinc-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Fall-Risk Score</span>
                  <Badge
                    variant={
                      latestFall.risk_level === 'High'
                        ? 'danger'
                        : latestFall.risk_level === 'Moderate'
                        ? 'warning'
                        : 'safe'
                    }
                  >
                    {latestFall.risk_level} ({latestFall.risk_score}/100)
                  </Badge>
                </div>
                <ul className="text-xs text-zinc-600 space-y-1">
                  {latestFall.recommendations.map((r, i) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {latestHome ? (
              <div className="rounded-xl border border-zinc-200 p-4 space-y-2">
                <div className="text-sm font-bold">Home Room Safety</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <span>Bathroom: {latestHome.bathroom_safe ? 'Safe' : 'Hazard Flagged'}</span>
                  <span>Bedroom: {latestHome.bedroom_safe ? 'Safe' : 'Hazard Flagged'}</span>
                  <span>Staircase: {latestHome.staircase_safe ? 'Safe' : 'Hazard Flagged'}</span>
                  <span>Kitchen: {latestHome.kitchen_safe ? 'Safe' : 'Hazard Flagged'}</span>
                </div>
                {latestHome.hazards_found.length > 0 && (
                  <ul className="text-xs text-amber-800 space-y-1 pt-1">
                    {latestHome.hazards_found.map((h, i) => (
                      <li key={i}>• Hazard: {h}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4" />
              Recent Activity &amp; In-App Notifications
            </CardTitle>
            <CardDescription>
              Real-time in-app notifications persisted in the database
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {snapshot.notifications.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
                No notifications logged yet.
              </div>
            ) : (
              snapshot.notifications.map((n) => (
                <div key={n.id} className="rounded-xl border border-zinc-200 px-3.5 py-2.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#0A0A0A]">{n.title}</span>
                      {n.category === 'ambient_voice' && (
                        <Badge variant="danger" className="text-[10px]">
                          Ambient Audio
                        </Badge>
                      )}
                    </div>
                    <span className="text-[11px] text-zinc-500">{formatDateTime(n.created_at)}</span>
                  </div>
                  <p className="text-xs text-zinc-600">{n.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Automated WhatsApp Alerts (CallMeBot Prototype Relay) */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              WhatsApp Emergency Alerts (CallMeBot)
            </CardTitle>
            <Badge
              variant={
                waConfig?.configured && waConfig?.enabled
                  ? 'safe'
                  : waConfig?.configured
                  ? 'warning'
                  : 'outline'
              }
            >
              {waConfig?.configured && waConfig?.enabled
                ? 'Active • Auto-Alerting'
                : waConfig?.configured
                ? 'Paused'
                : 'Setup Needed'}
            </Badge>
          </div>
          <CardDescription>
            Automatically sends a WhatsApp message via CallMeBot whenever SOS, an unanswered Fall, Ambient Voice Threat, High-Risk Scam, or Missed Medication occurs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-700 space-y-1">
            <p className="font-bold text-[#0A0A0A]">Quick CallMeBot Prototype Setup:</p>
            <p>
              1. On WhatsApp, activate CallMeBot by sending <span className="font-mono font-semibold">&quot;I allow callmebot to send me messages&quot;</span> to the CallMeBot bot to get your free API key.
            </p>
            <p>
              2. Enter your phone number (with country code, e.g. <span className="font-mono">+919876543210</span>) and API key below, or set <span className="font-mono">CALLMEBOT_PHONE</span> &amp; <span className="font-mono">CALLMEBOT_API_KEY</span> in Render env vars.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700" htmlFor="wa-phone-input">
                Recipient WhatsApp Number
              </label>
              <Input
                id="wa-phone-input"
                type="tel"
                placeholder="+919876543210"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                className="min-h-[44px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-zinc-700" htmlFor="wa-apikey-input">
                CallMeBot API Key {waConfig?.apiKeyMasked ? `(Saved: ${waConfig.apiKeyMasked})` : ''}
              </label>
              <Input
                id="wa-apikey-input"
                type="password"
                placeholder={waConfig?.configured ? 'Leave blank to keep saved key' : 'Enter CallMeBot API key'}
                value={waApiKey}
                onChange={(e) => setWaApiKey(e.target.value)}
                className="min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={waEnabled}
                onChange={(e) => setWaEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-400"
              />
              <span>Auto-send WhatsApp on SOS, Fall, Ambient Threat &amp; Missed Pill</span>
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                disabled={waBusy}
                onClick={handleSaveWhatsApp}
              >
                {waBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>Save WhatsApp Config</span>
              </Button>
              <Button
                type="button"
                className="min-h-[44px]"
                disabled={waBusy || (!waPhone && !waConfig?.phone)}
                onClick={handleTestWhatsApp}
              >
                {waBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>Send Test Alert</span>
              </Button>
            </div>
          </div>

          {waFeedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                waFeedback.ok
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-red-300 bg-red-50 text-red-900'
              }`}
            >
              {waFeedback.text}
            </div>
          )}

          {waConfig?.lastStatus && (
            <p className="text-[11px] text-zinc-500">
              Last delivery status: {waConfig.lastStatus}
              {waConfig.lastSentAt ? ` • ${formatDateTime(waConfig.lastSentAt)}` : ''}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
