import { useState } from 'react';
import { Ambulance, CheckCircle2, MapPin, Navigation, PhoneCall, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { IncidentTimeline } from '@/components/IncidentTimeline';
import type { IncidentStatus, ThunaWorkspaceSnapshot } from '@/types/thuna';
import { setResponderAvailability, updateEmergencyStatus } from '@/services/thunaApi';

export function ResponderDashboard({
  snapshot,
  onSnapshotUpdate,
  onNotify,
}: {
  snapshot: ThunaWorkspaceSnapshot;
  onSnapshotUpdate: (next: ThunaWorkspaceSnapshot) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [availBusy, setAvailBusy] = useState(false);

  const responder = snapshot.responderProfile;
  const activeIncidents = snapshot.incidents.filter((i) =>
    ['active', 'accepted', 'responding', 'arrived'].includes(i.status)
  );
  const pastIncidents = snapshot.incidents.filter((i) =>
    ['resolved', 'cancelled'].includes(i.status)
  );

  async function handleToggleAvailability() {
    setAvailBusy(true);
    try {
      const res = await setResponderAvailability(!responder.responder_available);
      onSnapshotUpdate(res.snapshot);
      onNotify(`Responder status set to ${!responder.responder_available ? 'Available' : 'Unavailable'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update availability', true);
    } finally {
      setAvailBusy(false);
    }
  }

  async function handleStatusTransition(incidentId: string, nextStatus: IncidentStatus) {
    setBusyId(incidentId);
    try {
      const res = await updateEmergencyStatus(incidentId, {
        status: nextStatus,
        actorRole: 'responder',
        actorId: responder.id,
        actorName: responder.full_name,
      });
      onSnapshotUpdate(res.snapshot);
      onNotify(`Incident updated to ${nextStatus.toUpperCase()}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed', true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Responder Profile & Availability */}
      <Card>
        <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A0A0A] text-white shrink-0">
              <Ambulance className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-[#0A0A0A]">{responder.full_name}</h1>
                <Badge variant={responder.responder_available ? 'safe' : 'muted'}>
                  {responder.responder_available ? 'On-Call Available' : 'Offline / Unavailable'}
                </Badge>
              </div>
              <p className="text-sm text-zinc-600">{responder.responder_unit}</p>
              <p className="text-xs text-zinc-500 mt-0.5">
                {responder.location_label} • {responder.phone}
              </p>
            </div>
          </div>

          <Button
            variant={responder.responder_available ? 'outline' : 'default'}
            className="min-h-[44px] w-full sm:w-auto"
            disabled={availBusy}
            onClick={handleToggleAvailability}
          >
            {availBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {responder.responder_available ? 'Go Unavailable' : 'Set Available'}
          </Button>
        </CardContent>
      </Card>

      {/* Incoming Active Emergency Requests */}
      <Card className={activeIncidents.length > 0 ? 'border-2 border-red-600' : ''}>
        <CardHeader>
          <CardTitle>Incoming Emergency Requests</CardTitle>
          <CardDescription>
            Accept requests and update live response progress for family visibility
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {activeIncidents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500">
              No active emergency requests right now. Standing by.
            </div>
          ) : (
            activeIncidents.map((inc) => {
              const isBusy = busyId === inc.id;
              return (
                <div key={inc.id} className="space-y-4 rounded-2xl border border-zinc-200 p-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-zinc-50 border border-zinc-200 p-4 text-xs">
                    <div className="space-y-1">
                      <div className="font-bold text-[#0A0A0A] flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" />
                        Senior Details &amp; Home Access
                      </div>
                      <p>
                        <strong>Resident:</strong> {snapshot.seniorProfile.full_name} ({snapshot.seniorProfile.phone})
                      </p>
                      <p>
                        <strong>Address:</strong> {snapshot.seniorProfile.location_label}
                      </p>
                      <p>
                        <strong>Gate Info:</strong> {snapshot.seniorProfile.gate_directions}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div className="font-bold text-[#0A0A0A]">Medical Notes</div>
                      <p className="text-zinc-700">{snapshot.seniorProfile.medical_notes}</p>
                      <a
                        href={`tel:${snapshot.seniorProfile.phone?.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-black underline pt-1"
                      >
                        <PhoneCall className="h-3.5 w-3.5" />
                        Call Resident
                      </a>
                    </div>
                  </div>

                  <IncidentTimeline incident={inc} />

                  {/* Fast-Action Responder Status Buttons */}
                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                    {inc.status === 'active' && (
                      <Button
                        size="lg"
                        className="w-full sm:w-auto min-h-[48px]"
                        disabled={isBusy}
                        onClick={() => handleStatusTransition(inc.id, 'accepted')}
                      >
                        {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                        Accept Request
                      </Button>
                    )}

                    {['accepted'].includes(inc.status) && (
                      <Button
                        size="lg"
                        className="w-full sm:w-auto min-h-[48px]"
                        disabled={isBusy}
                        onClick={() => handleStatusTransition(inc.id, 'responding')}
                      >
                        <Navigation className="h-4 w-4" />
                        Mark Responding (En Route)
                      </Button>
                    )}

                    {['accepted', 'responding'].includes(inc.status) && (
                      <Button
                        size="lg"
                        variant="outline"
                        className="w-full sm:w-auto min-h-[48px]"
                        disabled={isBusy}
                        onClick={() => handleStatusTransition(inc.id, 'arrived')}
                      >
                        Mark Arrived
                      </Button>
                    )}

                    {['accepted', 'responding', 'arrived'].includes(inc.status) && (
                      <Button
                        size="lg"
                        variant="safe"
                        className="w-full sm:w-auto min-h-[48px]"
                        disabled={isBusy}
                        onClick={() => handleStatusTransition(inc.id, 'resolved')}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Resolve Incident
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Past / Resolved Incidents */}
      {pastIncidents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Resolved &amp; Closed Incidents</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pastIncidents.map((inc) => (
              <IncidentTimeline key={inc.id} incident={inc} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
