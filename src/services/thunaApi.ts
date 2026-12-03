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

const DEMO_SENIOR_ID = '11111111-1111-4111-8111-111111111111';
const DEMO_RESPONDER_ID = '33333333-3333-4333-8333-333333333333';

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

export interface WhatsAppConfigStatus {
  enabled: boolean;
  configured: boolean;
  phone: string;
  apiKeyMasked: string;
  source: 'dashboard' | 'env' | 'none';
  lastSentAt: string | null;
  lastStatus: string | null;
}

export async function getWhatsAppConfig(): Promise<WhatsAppConfigStatus> {
  return apiFetch<WhatsAppConfigStatus>('/api/whatsapp/config');
}

export async function saveWhatsAppConfig(payload: {
  phone?: string;
  apiKey?: string;
  enabled?: boolean;
}): Promise<WhatsAppConfigStatus> {
  return apiFetch<WhatsAppConfigStatus>('/api/whatsapp/config', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendTestWhatsApp(payload?: {
  phone?: string;
  apiKey?: string;
  message?: string;
}): Promise<{ ok: boolean; detail?: string; reason?: string; config: WhatsAppConfigStatus }> {
  return apiFetch<{ ok: boolean; detail?: string; reason?: string; config: WhatsAppConfigStatus }>(
    '/api/whatsapp/test',
    {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }
  );
}

async function relayWhatsAppAlert(payload: {
  eventType: string;
  title: string;
  body: string;
  latitude?: number | null;
  longitude?: number | null;
}) {
  try {
    await fetch('/api/whatsapp/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking: emergency logging must succeed even if external relay fails
  }
}

export async function loginWithDemoAccount(params: { email?: string; role?: UserRole }): Promise<Profile> {
  if (isSupabaseConfigured && supabase) {
    const query = params.email
      ? supabase.from('profiles').select('*').eq('email', params.email.trim()).maybeSingle()
      : supabase.from('profiles').select('*').eq('role', params.role || 'senior').maybeSingle();

    const { data: prof } = await query;
    if (prof) return prof as Profile;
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
      const medMap = new Map((medicationSchedules || []).map((m) => [m.id, m.name]));
      const incWithEvents = (incidents || []).map((inc) => ({
        ...inc,
        events: (events || []).filter((e) => e.incident_id === inc.id),
      }));
      const enrichedLogs = (medicationLogs || []).map((l) => ({
        ...l,
        medication_name: medMap.get(l.schedule_id) || 'Medication',
      }));
      return {
        seniorProfile,
        familyProfile,
        responderProfile,
        contacts: contacts || [],
        incidents: incWithEvents,
        fraudReports: fraudReports || [],
        medicationSchedules: medicationSchedules || [],
        medicationLogs: enrichedLogs,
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
    'pill_dispenser_event',
    'ambient_voice_alert',
    'fall_detected',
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
  if (isSupabaseConfigured && supabase) {
    const { data: existing } = await supabase
      .from('emergency_incidents')
      .select('*')
      .eq('senior_id', DEMO_SENIOR_ID)
      .in('status', ['active', 'accepted', 'responding', 'arrived'])
      .limit(1);

    if (existing && existing.length > 0) {
      return { duplicatePrevented: true, snapshot: await fetchWorkspaceSnapshot() };
    }

    const { data: created, error } = await supabase
      .from('emergency_incidents')
      .insert({
        senior_id: DEMO_SENIOR_ID,
        incident_type: payload.incidentType,
        status: 'active',
        summary: payload.summary,
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
        location_note: payload.locationNote || 'Baker Junction, Kottayam',
        is_demo_simulated: Boolean(payload.isDemoSimulated),
      })
      .select('*')
      .single();

    if (error || !created) throw new Error(error?.message || 'Failed to create incident in Supabase');

    await Promise.all([
      supabase.from('emergency_events').insert({
        incident_id: created.id,
        actor_id: DEMO_SENIOR_ID,
        actor_name: 'Lakshmi Amma',
        event_type: 'created',
        note: payload.summary,
      }),
      supabase.from('notification_logs').insert([
        {
          senior_id: DEMO_SENIOR_ID,
          target_role: 'family',
          category: 'emergency',
          title: 'URGENT: Family Emergency Alert',
          body: `${payload.summary} (Supabase Realtime alert)`,
          is_demo_notification: true,
        },
        {
          senior_id: DEMO_SENIOR_ID,
          target_role: 'responder',
          category: 'emergency',
          title: 'URGENT: Community Responder Dispatch Needed',
          body: `${payload.summary} — Accept in Responder Dashboard`,
          is_demo_notification: true,
        },
      ]),
    ]);

    void relayWhatsAppAlert({
      eventType: payload.incidentType === 'fall_unanswered' ? 'FALL' : 'SOS',
      title: 'URGENT: Emergency Alert Active',
      body: payload.summary,
      latitude: payload.latitude ?? null,
      longitude: payload.longitude ?? null,
    });

    return { snapshot: await fetchWorkspaceSnapshot() };
  }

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
  if (isSupabaseConfigured && supabase) {
    if (
      ['accepted', 'responding', 'arrived', 'resolved'].includes(payload.status) &&
      payload.actorRole !== 'responder'
    ) {
      throw new Error('Only an authorized responder can update response status');
    }

    const defaultNotes: Record<string, string> = {
      accepted: 'Responder accepted the emergency request.',
      responding: 'Responder is en route to Baker Junction, Kottayam.',
      arrived: 'Responder arrived at Lakshmi Amma’s home.',
      resolved: 'Incident resolved safely.',
      cancelled: 'False alarm cancelled by senior/family.',
    };

    const updateFields: Record<string, unknown> = {
      status: payload.status,
      updated_at: new Date().toISOString(),
    };
    if (payload.actorRole === 'responder') {
      updateFields.responder_id = payload.actorId || DEMO_RESPONDER_ID;
    }

    const { error } = await supabase
      .from('emergency_incidents')
      .update(updateFields)
      .eq('id', incidentId);
    if (error) throw new Error(error.message);

    const noteText = payload.note || defaultNotes[payload.status] || payload.status;
    await Promise.all([
      supabase.from('emergency_events').insert({
        incident_id: incidentId,
        actor_id: payload.actorId,
        actor_name: payload.actorName,
        event_type: payload.status,
        note: noteText,
      }),
      supabase.from('notification_logs').insert({
        senior_id: DEMO_SENIOR_ID,
        target_role: 'all',
        category: 'emergency_update',
        title: `Emergency Status: ${payload.status.toUpperCase()}`,
        body: `${payload.actorName}: ${noteText}`,
        is_demo_notification: true,
      }),
    ]);

    return { snapshot: await fetchWorkspaceSnapshot() };
  }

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
  // Always run AI analysis on the secure backend (keeps GEMINI_API_KEY off frontend)
  const serverRes = await apiFetch<{ report: FraudReport; snapshot: ThunaWorkspaceSnapshot }>(
    '/api/fraud-reports',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );

  if (isSupabaseConfigured && supabase) {
    const r = serverRes.report;
    const { data: inserted, error } = await supabase
      .from('fraud_reports')
      .insert({
        senior_id: DEMO_SENIOR_ID,
        input_type: r.input_type,
        raw_content: r.raw_content,
        image_name: r.image_name,
        risk_score: r.risk_score,
        risk_level: r.risk_level,
        category: r.category,
        explanation: r.explanation,
        malayalam_explanation: r.malayalam_explanation,
        indicators: r.indicators,
        recommended_action: r.recommended_action,
        ai_provider: r.ai_provider,
        notified_family: false,
      })
      .select('*')
      .single();

    if (error || !inserted) throw new Error(error?.message || 'Failed to save fraud report to Supabase');
    return { report: inserted as FraudReport, snapshot: await fetchWorkspaceSnapshot() };
  }

  return serverRes;
}

export async function notifyFamilyAboutFraud(reportId: string) {
  if (isSupabaseConfigured && supabase) {
    const { data: rep } = await supabase
      .from('fraud_reports')
      .update({ notified_family: true })
      .eq('id', reportId)
      .select('*')
      .single();

    if (rep) {
      await supabase.from('notification_logs').insert({
        senior_id: DEMO_SENIOR_ID,
        target_role: 'family',
        category: 'fraud',
        title: `Scam Alert Sent to Family (${rep.risk_level}: ${rep.risk_score}/100)`,
        body: `${rep.category} — ${rep.explanation}`,
        is_demo_notification: true,
      });
      void relayWhatsAppAlert({
        eventType: 'FRAUD',
        title: `Scam Alert (${rep.risk_level}: ${rep.risk_score}/100)`,
        body: `${rep.category} — ${rep.explanation}`,
      });
    }
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>(`/api/fraud-reports/${reportId}/notify`, {
    method: 'POST',
  });
}

export async function reportAmbientVoiceSuspicion(payload: {
  transcript: string;
  sourceMode?: 'ambient_mic' | 'demo_audio';
}) {
  const serverRes = await apiFetch<{
    isSuspicious: boolean;
    report: FraudReport;
    snapshot: ThunaWorkspaceSnapshot;
  }>('/api/ambient-alert', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (isSupabaseConfigured && supabase) {
    const r = serverRes.report;
    const { data: inserted, error } = await supabase
      .from('fraud_reports')
      .insert({
        senior_id: DEMO_SENIOR_ID,
        input_type: 'text',
        raw_content: r.raw_content,
        image_name: null,
        risk_score: r.risk_score,
        risk_level: r.risk_level,
        category: r.category,
        explanation: r.explanation,
        malayalam_explanation: r.malayalam_explanation,
        indicators: r.indicators,
        recommended_action: r.recommended_action,
        ai_provider: r.ai_provider,
        notified_family: serverRes.isSuspicious,
      })
      .select('*')
      .single();

    if (error || !inserted) throw new Error(error?.message || 'Failed to save ambient alert to Supabase');

    if (serverRes.isSuspicious) {
      await supabase.from('notification_logs').insert({
        senior_id: DEMO_SENIOR_ID,
        target_role: 'family',
        category: 'ambient_voice',
        title: `URGENT: Ambient Voice Suspicion (${r.risk_level})`,
        body: `Heard near Amma's phone: "${payload.transcript}" — ${r.explanation}`,
        is_demo_notification: true,
      });
    }

    return {
      isSuspicious: serverRes.isSuspicious,
      report: inserted as FraudReport,
      snapshot: await fetchWorkspaceSnapshot(),
    };
  }

  return serverRes;
}

export async function reportFallDetectedAlert(payload: {
  delaySeconds?: number;
  source?: string;
}) {
  const delaySeconds = payload.delaySeconds ?? 30;
  const source = payload.source || 'Fall Sensor';
  const title = 'URGENT: Potential Fall Detected';
  const body = `${source} triggered on Lakshmi Amma’s phone (${delaySeconds}s check-in active before SOS escalation).`;

  if (isSupabaseConfigured && supabase) {
    await supabase.from('notification_logs').insert({
      senior_id: DEMO_SENIOR_ID,
      target_role: 'family',
      category: 'fall_alert',
      title,
      body,
      is_demo_notification: true,
    });
    void relayWhatsAppAlert({
      eventType: 'FALL DETECTED',
      title,
      body,
    });
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/fall-alert', {
    method: 'POST',
    body: JSON.stringify({ delaySeconds, source }),
  });
}

export async function askMalayalamCompanion(payload: { message: string; context?: string }) {
  return apiFetch<CompanionReply>('/api/companion', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordDailyCheckin(payload: {
  status: 'safe' | 'needs_help';
  channel: string;
  note?: string;
}) {
  if (isSupabaseConfigured && supabase) {
    const noteText = payload.note || 'Senior confirmed safe';
    await Promise.all([
      supabase.from('daily_checkins').insert({
        senior_id: DEMO_SENIOR_ID,
        status: payload.status,
        channel: payload.channel,
        note: noteText,
      }),
      supabase.from('notification_logs').insert({
        senior_id: DEMO_SENIOR_ID,
        target_role: 'family',
        category: 'checkin',
        title: 'Daily Check-In Confirmed',
        body: `${noteText} (${payload.channel})`,
        is_demo_notification: true,
      }),
    ]);
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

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
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('medication_schedules').insert({
      senior_id: DEMO_SENIOR_ID,
      name: payload.name,
      dosage: payload.dosage,
      reminder_time: payload.reminderTime,
      active: true,
    });
    if (error) throw new Error(error.message);
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/medications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logMedicationAction(
  scheduleId: string,
  payload: { status: 'taken' | 'skipped' | 'snoozed'; note?: string }
) {
  if (isSupabaseConfigured && supabase) {
    const { data: sched } = await supabase
      .from('medication_schedules')
      .select('name, dosage')
      .eq('id', scheduleId)
      .single();

    await Promise.all([
      supabase.from('medication_logs').insert({
        schedule_id: scheduleId,
        senior_id: DEMO_SENIOR_ID,
        status: payload.status,
        note: payload.note || `${sched?.name || 'Medication'} marked ${payload.status}`,
      }),
      supabase.from('notification_logs').insert({
        senior_id: DEMO_SENIOR_ID,
        target_role: 'family',
        category: 'medication',
        title: `Medication ${payload.status.toUpperCase()}: ${sched?.name || ''}`,
        body: `${sched?.name || 'Medication'} (${sched?.dosage || ''}) marked ${payload.status}.`,
        is_demo_notification: true,
      }),
    ]);
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>(`/api/medications/${scheduleId}/log`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function triggerSmartDispenserEvent(payload: {
  deviceId?: string;
  slotLabel: string;
  scheduleId?: string;
  eventType: 'dispensed_and_taken' | 'missed_dose';
}) {
  const deviceId = payload.deviceId || 'THUNA-BOX-01';
  if (isSupabaseConfigured && supabase) {
    let sched: { id: string; name: string; dosage: string } | null = null;
    if (payload.scheduleId) {
      const { data } = await supabase
        .from('medication_schedules')
        .select('id, name, dosage')
        .eq('id', payload.scheduleId)
        .maybeSingle();
      sched = data;
    } else {
      const { data } = await supabase
        .from('medication_schedules')
        .select('id, name, dosage')
        .eq('senior_id', DEMO_SENIOR_ID)
        .order('reminder_time', { ascending: true })
        .limit(1)
        .maybeSingle();
      sched = data;
    }

    if (!sched) throw new Error('No medication schedule found for dispenser slot');

    const isMissed = payload.eventType === 'missed_dose';
    const medStatus = isMissed ? 'skipped' : 'taken';
    const noteText = isMissed
      ? `Smart Pill Dispenser (${deviceId} • ${payload.slotLabel}): Scheduled dose not taken within window`
      : `Smart Pill Dispenser (${deviceId} • ${payload.slotLabel}): Compartment opened & ${sched.name} taken`;

    await Promise.all([
      supabase.from('medication_logs').insert({
        schedule_id: sched.id,
        senior_id: DEMO_SENIOR_ID,
        status: medStatus,
        note: noteText,
      }),
      supabase.from('notification_logs').insert({
        senior_id: DEMO_SENIOR_ID,
        target_role: 'family',
        category: 'pill_dispenser',
        title: isMissed
          ? `Missed Dose Alert (${deviceId}): ${sched.name}`
          : `Smart Pill Dispenser: ${sched.name} Taken`,
        body: `${noteText} (Supabase Realtime alert)`,
        is_demo_notification: true,
      }),
    ]);

    if (isMissed) {
      void relayWhatsAppAlert({
        eventType: 'MEDICATION',
        title: `Missed Dose Alert (${deviceId}): ${sched.name}`,
        body: noteText,
      });
    }

    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/pill-dispenser/event', {
    method: 'POST',
    body: JSON.stringify({ ...payload, deviceId }),
  });
}

export async function submitFallAssessment(payload: {
  previousFalls: boolean;
  balanceProblems: boolean;
  walkingDifficulties: boolean;
  dizziness: boolean;
  visionProblems: boolean;
}) {
  if (isSupabaseConfigured && supabase) {
    const flags = [
      payload.previousFalls,
      payload.balanceProblems,
      payload.walkingDifficulties,
      payload.dizziness,
      payload.visionProblems,
    ];
    const riskScore = flags.filter(Boolean).length * 20;
    const riskLevel = riskScore >= 60 ? 'High' : riskScore >= 30 ? 'Moderate' : 'Low';
    const recommendations: string[] = [];
    if (payload.previousFalls) recommendations.push('Schedule a physician review and keep SOS easily reachable.');
    if (payload.balanceProblems || payload.walkingDifficulties)
      recommendations.push('Use a walker or cane indoors and remove loose floor rugs.');
    if (payload.dizziness) recommendations.push('Stand up slowly from bed and stay hydrated.');
    if (payload.visionProblems) recommendations.push('Increase hallway night-lighting and keep glasses nearby.');
    if (recommendations.length === 0)
      recommendations.push('Maintain light daily walking and routine vision checks.');

    await supabase.from('fall_assessments').insert({
      senior_id: DEMO_SENIOR_ID,
      previous_falls: payload.previousFalls,
      balance_problems: payload.balanceProblems,
      walking_difficulties: payload.walkingDifficulties,
      dizziness: payload.dizziness,
      vision_problems: payload.visionProblems,
      risk_score: riskScore,
      risk_level: riskLevel,
      recommendations,
    });
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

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
  if (isSupabaseConfigured && supabase) {
    const hazards: string[] = [];
    const recs: string[] = [];
    if (!payload.bathroomSafe) {
      hazards.push('Bathroom slippery floor or missing grab bars');
      recs.push('Install bathroom grab rails and non-slip rubber mats.');
    }
    if (!payload.bedroomSafe) {
      hazards.push('Bedroom poor night lighting or obstructed bedside path');
      recs.push('Add a warm motion-sensor night light next to the bed.');
    }
    if (!payload.staircaseSafe) {
      hazards.push('Staircase missing handrail or uneven steps');
      recs.push('Ensure sturdy handrails on both sides of steps.');
    }
    if (!payload.kitchenSafe) {
      hazards.push('Kitchen high-shelf strain or wet floor hazard');
      recs.push('Move daily utensils to waist height and keep floor dry.');
    }
    if (recs.length === 0) recs.push('All checked home rooms meet basic fall-safety guidelines.');

    await supabase.from('home_safety_assessments').insert({
      senior_id: DEMO_SENIOR_ID,
      bathroom_safe: payload.bathroomSafe,
      bedroom_safe: payload.bedroomSafe,
      staircase_safe: payload.staircaseSafe,
      kitchen_safe: payload.kitchenSafe,
      hazards_found: hazards,
      recommendations: recs,
    });
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/home-safety', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function setResponderAvailability(available: boolean) {
  if (isSupabaseConfigured && supabase) {
    await supabase
      .from('profiles')
      .update({ responder_available: available })
      .eq('id', DEMO_RESPONDER_ID);
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/responder/availability', {
    method: 'PATCH',
    body: JSON.stringify({ available }),
  });
}

export async function adminResetDemo(adminPin: string) {
  if (adminPin !== 'THUNA-ADMIN-2026') {
    throw new Error('Invalid administrator PIN');
  }

  if (isSupabaseConfigured && supabase) {
    await Promise.all([
      supabase.from('notification_logs').delete().eq('senior_id', DEMO_SENIOR_ID),
      supabase.from('emergency_incidents').delete().eq('senior_id', DEMO_SENIOR_ID),
      supabase.from('fraud_reports').delete().eq('senior_id', DEMO_SENIOR_ID),
      supabase.from('medication_logs').delete().eq('senior_id', DEMO_SENIOR_ID),
      supabase.from('daily_checkins').delete().eq('senior_id', DEMO_SENIOR_ID),
      supabase.from('fall_assessments').delete().eq('senior_id', DEMO_SENIOR_ID),
      supabase.from('home_safety_assessments').delete().eq('senior_id', DEMO_SENIOR_ID),
    ]);
    return { snapshot: await fetchWorkspaceSnapshot() };
  }

  return apiFetch<{ snapshot: ThunaWorkspaceSnapshot }>('/api/admin/reset-demo', {
    method: 'POST',
    body: JSON.stringify({ adminPin }),
  });
}
