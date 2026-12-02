export type UserRole = 'senior' | 'family' | 'responder' | 'admin';

export type IncidentStatus =
  | 'active'
  | 'accepted'
  | 'responding'
  | 'arrived'
  | 'resolved'
  | 'cancelled';

export type IncidentType = 'sos' | 'fall_unanswered' | 'fraud_escalation';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  malayalam_name: string | null;
  role: UserRole;
  phone: string | null;
  location_label: string;
  latitude: number | null;
  longitude: number | null;
  responder_available: boolean;
  responder_unit: string | null;
  medical_notes: string | null;
  gate_directions: string | null;
  created_at: string;
}

export interface EmergencyContact {
  id: string;
  senior_id: string;
  name: string;
  relation: string;
  phone: string;
  priority_order: number;
}

export interface EmergencyEvent {
  id: string;
  incident_id: string;
  actor_id: string | null;
  actor_name: string;
  event_type: string;
  note: string;
  created_at: string;
}

export interface EmergencyIncident {
  id: string;
  senior_id: string;
  responder_id: string | null;
  incident_type: IncidentType;
  status: IncidentStatus;
  summary: string;
  latitude: number | null;
  longitude: number | null;
  location_note: string | null;
  is_demo_simulated: boolean;
  created_at: string;
  updated_at: string;
  events?: EmergencyEvent[];
}

export interface FraudReport {
  id: string;
  senior_id: string;
  input_type: 'text' | 'image';
  raw_content: string;
  image_name: string | null;
  risk_score: number;
  risk_level: 'Safe' | 'Suspicious' | 'High Risk';
  category: string;
  explanation: string;
  malayalam_explanation: string;
  indicators: string[];
  recommended_action: string;
  ai_provider: string;
  notified_family: boolean;
  created_at: string;
}

export interface MedicationSchedule {
  id: string;
  senior_id: string;
  name: string;
  dosage: string;
  reminder_time: string;
  active: boolean;
  created_at: string;
}

export interface MedicationLog {
  id: string;
  schedule_id: string;
  senior_id: string;
  status: 'taken' | 'skipped' | 'snoozed';
  note: string | null;
  logged_at: string;
  medication_name?: string;
}

export interface DailyCheckin {
  id: string;
  senior_id: string;
  status: 'safe' | 'needs_help';
  channel: string;
  note: string | null;
  created_at: string;
}

export interface FallAssessment {
  id: string;
  senior_id: string;
  previous_falls: boolean;
  balance_problems: boolean;
  walking_difficulties: boolean;
  dizziness: boolean;
  vision_problems: boolean;
  risk_score: number;
  risk_level: 'Low' | 'Moderate' | 'High';
  recommendations: string[];
  created_at: string;
}

export interface HomeSafetyAssessment {
  id: string;
  senior_id: string;
  bathroom_safe: boolean;
  bedroom_safe: boolean;
  staircase_safe: boolean;
  kitchen_safe: boolean;
  hazards_found: string[];
  recommendations: string[];
  created_at: string;
}

export interface NotificationLog {
  id: string;
  senior_id: string;
  target_role: 'senior' | 'family' | 'responder' | 'all';
  category: string;
  title: string;
  body: string;
  is_demo_notification: boolean;
  read_at: string | null;
  created_at: string;
}

export interface CompanionReply {
  replyMl: string;
  replyEn: string;
  intent: 'help' | 'emergency' | 'scam' | 'medication' | 'general';
  suggestSos: boolean;
  suggestScamCheck: boolean;
  suggestMedication: boolean;
  provider: string;
}

export interface ThunaWorkspaceSnapshot {
  seniorProfile: Profile;
  familyProfile: Profile;
  responderProfile: Profile;
  contacts: EmergencyContact[];
  incidents: EmergencyIncident[];
  fraudReports: FraudReport[];
  medicationSchedules: MedicationSchedule[];
  medicationLogs: MedicationLog[];
  checkins: DailyCheckin[];
  fallAssessments: FallAssessment[];
  homeSafetyAssessments: HomeSafetyAssessment[];
  notifications: NotificationLog[];
  backendMode: 'supabase' | 'local-sqlite';
}
