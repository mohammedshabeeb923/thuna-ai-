import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  CompanionReply,
  FraudReport,
  IncidentStatus,
  IncidentType,
  Profile,
  ThunaWorkspaceSnapshot,
  UserRole,
} from '@/types/thuna';

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function loginWithDemoAccount(params: { email?: string; role?: UserRole }): Promise<Profile> {
  if (isSupabaseConfigured && supabase && params.email) {
    const { error } = await supabase.auth.signInWithPassword({
      email: params.email,
      password: 'thuna-demo-password',
    });
    if (!error) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('email', params.email)
        .single();
      if (prof) return prof as Profile;
    }
  }

  const res = await apiFetch<{ user: Profile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.user;
}

export async function fetchWorkspaceSnapshot(): Promise<ThunaWorkspaceSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const [
      { data: profiles },
      { data: contacts },
      { data: incidents },
      { data: events },
      { data: fraudReports },
      { data: medicationSchedules },
      { data: medicationLogs },
      { data: checkins },
      { data: fallAssessments },
      { data: homeSafetyAssessments },
      { data: notifications },
    ] = await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('emergency_contacts').select('*').order('priority_order'),
      supabase.from('emergency_incidents').select('*').order('created_at', { ascending: false }),
      supabase.from('emergency_events').select('*').order('created_at', { ascending: true }),
      supabase.from('fraud_reports').select('*').order('created_at', { ascending: false }),
      supabase.from('medication_schedules').select('*').order('reminder_time'),
      supabase.from('medication_logs').select('*').order('logged_at', { ascending: false }).limit(30),
      supabase.from('daily_checkins').select('*').order('created_at', { ascending: false }).limit(20),
      supabase.from('fall_assessments').select('*').order('created_at', { ascending: false }).limit(10),
      supabase.from('home_safety_assessments').select('*').order('created_at', { ascending: false }).limit(10),
      supabase.from('notification_logs').select('*').order('created_at', { ascending: false }).limit(30),
    ]);

    if (profiles && profiles.length >= 3) {
      const seniorProfile = profiles.find((p) => p.role === 'senior') as Profile;
      const familyProfile = profiles.find((p) => p.role === 'family') as Profile;
      const responderProfile = profiles.find((p) => p.role === 'responder') as Profile;
      const incWithEvents = (incidents || []).map((inc) => ({
        ...inc,
        events: (events || []).filter((e) => e.incident_id === inc.id),
      }));
      return {
        seniorProfile,
        familyProfile,
        responderProfile,
        contacts: contacts || [],
        incidents: incWithEvents,
        fraudReports: fraudReports || [],
        medicationSchedules: medicationSchedules || [],
        medicationLogs: medicationLogs || [],
        checkins: checkins || [],
        fallAssessments: fallAssessments || [],
        homeSafetyAssessments: homeSafetyAssessments || [],
        notifications: notifications || [],
        backendMode: 'supabase',
      };
    }
  }

  return apiFetch<ThunaWorkspaceSnapshot>('/api/snapshot');
}

export function subscribeRealtimeUpdates(onUpdate: () => void): () => void {
  if (isSupabaseConfigured && supabase) {
    const client = supabase;
    const channel = client
      .channel('thuna-mvp-realtime')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => onUpdate())
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }

  const evtSource = new EventSource('/api/stream');
  const handler = () => onUpdate();
  [
    'incident_created',
    'incident_updated',
    'fraud_analyzed',
    'fraud_notified',
    'checkin_created',
    'med_updated',
    'med_logged',
    'fall_assessed',
    'home_safety_assessed',
    'responder_updated',
    'demo_reset',
  ].forEach((ev) => evtSource.addEventListener(ev, handler));

  return () => evtSource.close();
}

export async function triggerEmergencyIncident(payload: {
  incidentType: IncidentType;
  summary: string;
  latitude?: number | null;
  longitude?: number | null;
  locationNote?: string;
  isDemoSimulated?: boolean;
}) {
  return apiFetch<{ duplicatePrevented?: boolean; snapshot?: ThunaWorkspaceSnapshot }>('/api/incidents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateEmergencyStatus(
  incidentId: string,
  payload: {
    status: IncidentStatus;
    actorRole: UserRole;
    actorId: string;
    actorName: string;
    note?: string;
  }
) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>(`/api/incidents/${incidentId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function analyzeScamSubmission(payload: {
  inputType: 'text' | 'image';
  rawContent: string;
  imageBase64?: string | null;
  imageMime?: string | null;
  imageName?: string | null;
}) {
  return apiFetch<{ report: FraudReport; snapshot: ThunaWorkspaceSnapshot }>('/api/fraud-reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function notifyFamilyAboutFraud(reportId: string) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>(`/api/fraud-reports/${reportId}/notify`, {
    method: 'POST',
  });
}

export async function askMalayalamCompanion(payload: { message: string; context?: string }) {
  return apiFetch<CompanionReply>('/api/companion', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordDailyCheckin(payload: { status: 'safe' | 'needs_help'; channel: string; note?: string }) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/checkins', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function addMedicationSchedule(payload: {
  name: string;
  dosage: string;
  reminderTime: string;
}) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/medications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logMedicationAction(
  scheduleId: string,
  payload: { status: 'taken' | 'skipped' | 'snoozed'; note?: string }
) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>(`/api/medications/${scheduleId}/log`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitFallAssessment(payload: {
  previousFalls: boolean;
  balanceProblems: boolean;
  walkingDifficulties: boolean;
  dizziness: boolean;
  visionProblems: boolean;
}) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/fall-assessments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function submitHomeSafetyAssessment(payload: {
  bathroomSafe: boolean;
  bedroomSafe: boolean;
  staircaseSafe: boolean;
  kitchenSafe: boolean;
}) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/home-safety', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function setResponderAvailability(available: boolean) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/responder/availability', {
    method: 'PATCH',
    body: JSON.stringify({ available }),
  });
}

export async function adminResetDemo(adminPin: string) {
  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/admin/reset-demo', {
    method: 'POST',
    body: JSON.stringify({ adminPin }),
  });
}
