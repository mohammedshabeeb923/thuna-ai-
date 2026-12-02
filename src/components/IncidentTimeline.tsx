import { Clock, CheckCircle2, ShieldAlert, Navigation, XCircle } from 'lucide-react';
import type { EmergencyIncident } from '@/types/thuna';
import { Badge } from '@/components/ui/badge';

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function statusBadgeVariant(status: EmergencyIncident['status']) {
  if (status === 'resolved') return 'safe';
  if (status === 'cancelled') return 'muted';
  if (status === 'active') return 'danger';
  return 'warning';
}

export function IncidentTimeline({ incident }: { incident: EmergencyIncident }) {
  const events = incident.events || [];

  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-red-600" />
          <span className="text-sm font-bold text-[#0A0A0A]">
            {incident.incident_type === 'fall_unanswered'
              ? 'Unanswered Fall Alert Escalation'
              : 'Emergency SOS Incident'}
          </span>
          {incident.is_demo_simulated && (
            <Badge variant="muted">Demo Simulated</Badge>
          )}
        </div>
        <Badge variant={statusBadgeVariant(incident.status)}>
          {incident.status.toUpperCase()}
        </Badge>
      </div>

      <p className="text-xs text-zinc-600">{incident.summary}</p>
      {incident.location_note && (
        <p className="text-xs text-zinc-700 flex items-center gap-1.5">
          <Navigation className="h-3.5 w-3.5 text-zinc-500" />
          <span>{incident.location_note}</span>
          {incident.latitude && incident.longitude && (
            <span className="text-zinc-500">
              ({incident.latitude.toFixed(4)}, {incident.longitude.toFixed(4)})
            </span>
          )}
        </p>
      )}

      <div className="border-t border-zinc-200 pt-3 space-y-2.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
          Complete Incident Timeline
        </div>
        {events.length === 0 ? (
          <p className="text-xs text-zinc-500">No timeline events recorded yet.</p>
        ) : (
          <ol className="space-y-2">
            {events.map((ev) => (
              <li key={ev.id} className="flex items-start gap-2.5 text-xs">
                {ev.event_type === 'resolved' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : ev.event_type === 'cancelled' ? (
                  <XCircle className="h-4 w-4 text-zinc-500 shrink-0 mt-0.5" />
                ) : (
                  <Clock className="h-4 w-4 text-zinc-800 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-[#0A0A0A]">
                      {ev.actor_name} • {ev.event_type.toUpperCase()}
                    </span>
                    <span className="text-[11px] text-zinc-500">{formatDateTime(ev.created_at)}</span>
                  </div>
                  <p className="text-zinc-600 mt-0.5">{ev.note}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
