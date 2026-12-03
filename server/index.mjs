import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ENV_PATH = path.resolve(__dirname, '..', '.env');
const DB_PATH = path.join(__dirname, 'thuna.db');
const PORT = Number(process.env.PORT || process.env.THUNA_API_PORT || 8787);
const HOST = process.env.PORT ? '0.0.0.0' : '127.0.0.1';

// Load local .env without overriding host/Render environment variables
if (fs.existsSync(ENV_PATH)) {
  try {
    const rawEnv = fs.readFileSync(ENV_PATH, 'utf8');
    for (const line of rawEnv.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore optional .env parse error
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  db.exec(`
    create table if not exists profiles (
      id text primary key,
      email text unique not null,
      password_hash text not null,
      full_name text not null,
      malayalam_name text,
      role text not null,
      phone text,
      location_label text not null,
      latitude real,
      longitude real,
      responder_available integer default 0,
      responder_unit text,
      medical_notes text,
      gate_directions text,
      created_at text not null
    );

    create table if not exists family_connections (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      family_id text not null references profiles(id) on delete cascade,
      relationship text not null,
      is_primary integer not null default 1,
      created_at text not null
    );

    create table if not exists emergency_contacts (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      name text not null,
      relation text not null,
      phone text not null,
      priority_order integer not null default 1,
      created_at text not null
    );

    create table if not exists emergency_incidents (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      responder_id text references profiles(id) on delete set null,
      incident_type text not null,
      status text not null,
      summary text not null,
      latitude real,
      longitude real,
      location_note text,
      is_demo_simulated integer not null default 0,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists emergency_events (
      id text primary key,
      incident_id text not null references emergency_incidents(id) on delete cascade,
      actor_id text references profiles(id) on delete set null,
      actor_name text not null,
      event_type text not null,
      note text not null,
      created_at text not null
    );

    create table if not exists fraud_reports (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      input_type text not null,
      raw_content text not null,
      image_name text,
      risk_score integer not null,
      risk_level text not null,
      category text not null,
      explanation text not null,
      malayalam_explanation text not null,
      indicators text not null,
      recommended_action text not null,
      ai_provider text not null,
      notified_family integer not null default 0,
      created_at text not null
    );

    create table if not exists medication_schedules (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      name text not null,
      dosage text not null,
      reminder_time text not null,
      active integer not null default 1,
      created_at text not null
    );

    create table if not exists medication_logs (
      id text primary key,
      schedule_id text not null references medication_schedules(id) on delete cascade,
      senior_id text not null references profiles(id) on delete cascade,
      status text not null,
      note text,
      logged_at text not null
    );

    create table if not exists daily_checkins (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      status text not null,
      channel text not null,
      note text,
      created_at text not null
    );

    create table if not exists fall_assessments (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      previous_falls integer not null,
      balance_problems integer not null,
      walking_difficulties integer not null,
      dizziness integer not null,
      vision_problems integer not null,
      risk_score integer not null,
      risk_level text not null,
      recommendations text not null,
      created_at text not null
    );

    create table if not exists home_safety_assessments (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      bathroom_safe integer not null,
      bedroom_safe integer not null,
      staircase_safe integer not null,
      kitchen_safe integer not null,
      hazards_found text not null,
      recommendations text not null,
      created_at text not null
    );

    create table if not exists notification_logs (
      id text primary key,
      senior_id text not null references profiles(id) on delete cascade,
      target_role text not null,
      category text not null,
      title text not null,
      body text not null,
      is_demo_notification integer not null default 1,
      read_at text,
      created_at text not null
    );

    create table if not exists whatsapp_config (
      id text primary key,
      phone text not null default '',
      api_key text not null default '',
      enabled integer not null default 1,
      last_sent_at text,
      last_status text,
      updated_at text not null
    );
  `);
}

function nowIso() {
  return new Date().toISOString();
}

function uuid() {
  return crypto.randomUUID();
}

const DEMO_SENIOR_ID = '11111111-1111-4111-8111-111111111111';
const DEMO_FAMILY_ID = '22222222-2222-4222-8222-222222222222';
const DEMO_RESPONDER_ID = '33333333-3333-4333-8333-333333333333';

function seedDatabase(forceReset = false) {
  if (forceReset) {
    db.exec(`
      delete from notification_logs;
      delete from home_safety_assessments;
      delete from fall_assessments;
      delete from daily_checkins;
      delete from medication_logs;
      delete from medication_schedules;
      delete from fraud_reports;
      delete from emergency_events;
      delete from emergency_incidents;
      delete from emergency_contacts;
      delete from family_connections;
      delete from profiles;
    `);
  }

  const count = db.prepare('select count(*) as c from profiles').get().c;
  if (count > 0) return;

  const ts = nowIso();
  const earlier = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

  const insertProfile = db.prepare(`
    insert into profiles (
      id, email, password_hash, full_name, malayalam_name, role, phone,
      location_label, latitude, longitude, responder_available, responder_unit,
      medical_notes, gate_directions, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertProfile.run(
    DEMO_SENIOR_ID,
    'lakshmi.amma@thuna.demo',
    'thuna-demo',
    'Lakshmi Amma',
    'ലക്ഷ്മി അമ്മ',
    'senior',
    '+91 98470 11204',
    'Baker Junction, Kottayam, Kerala',
    9.5916,
    76.5222,
    0,
    null,
    'Hypertension (Amlodipine 5mg morning), mild osteoarthritis, allergic to Penicillin. Blood group O+.',
    'White wrought-iron gate opposite Baker Memorial lane. Spare key with Radha Teacher next door.',
    ts
  );

  insertProfile.run(
    DEMO_FAMILY_ID,
    'rahul.nair@thuna.demo',
    'thuna-demo',
    'Rahul Nair',
    'രാഹുൽ നായർ',
    'family',
    '+971 50 482 9104',
    'Dubai Marina, UAE (Monitoring Kottayam)',
    null,
    null,
    0,
    null,
    null,
    null,
    ts
  );

  insertProfile.run(
    DEMO_RESPONDER_ID,
    'bindu.responder@thuna.demo',
    'thuna-demo',
    'Bindu M.',
    'ബിന്ദു എം.',
    'responder',
    '+91 94471 88320',
    'Kottayam East (400m from Baker Junction)',
    9.5944,
    76.5246,
    1,
    'Kudumbashree Ayalkoottam Rapid Care Unit #14',
    null,
    null,
    ts
  );

  db.prepare(
    'insert into family_connections (id, senior_id, family_id, relationship, is_primary, created_at) values (?, ?, ?, ?, ?, ?)'
  ).run(uuid(), DEMO_SENIOR_ID, DEMO_FAMILY_ID, 'Son', 1, ts);

  const insertContact = db.prepare(
    'insert into emergency_contacts (id, senior_id, name, relation, phone, priority_order, created_at) values (?, ?, ?, ?, ?, ?, ?)'
  );
  insertContact.run(uuid(), DEMO_SENIOR_ID, 'Rahul Nair', 'Son (Dubai)', '+971 50 482 9104', 1, ts);
  insertContact.run(uuid(), DEMO_SENIOR_ID, 'Radha Teacher', 'Next-Door Neighbour (50m)', '+91 98470 51209', 2, ts);
  insertContact.run(uuid(), DEMO_SENIOR_ID, 'Bindu M.', 'Kudumbashree Responder (400m)', '+91 94471 88320', 3, ts);
  insertContact.run(uuid(), DEMO_SENIOR_ID, '108 / Janmaithri Police', 'Emergency Services', '108 / 112', 4, ts);

  const med1 = uuid();
  const med2 = uuid();
  const insertMed = db.prepare(
    'insert into medication_schedules (id, senior_id, name, dosage, reminder_time, active, created_at) values (?, ?, ?, ?, ?, ?, ?)'
  );
  insertMed.run(med1, DEMO_SENIOR_ID, 'Amlodipine', '5 mg • 1 tablet after breakfast', '08:30', 1, ts);
  insertMed.run(med2, DEMO_SENIOR_ID, 'Metformin', '500 mg • 1 tablet after dinner', '20:30', 1, ts);

  db.prepare(
    'insert into medication_logs (id, schedule_id, senior_id, status, note, logged_at) values (?, ?, ?, ?, ?, ?)'
  ).run(uuid(), med1, DEMO_SENIOR_ID, 'taken', 'Confirmed during morning routine', earlier);

  db.prepare(
    'insert into daily_checkins (id, senior_id, status, channel, note, created_at) values (?, ?, ?, ?, ?, ?)'
  ).run(uuid(), DEMO_SENIOR_ID, 'safe', 'voice_checkin', 'Morning check-in completed ("സുഖമാണ്")', earlier);

  db.prepare(
    `insert into fall_assessments (
      id, senior_id, previous_falls, balance_problems, walking_difficulties,
      dizziness, vision_problems, risk_score, risk_level, recommendations, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uuid(),
    DEMO_SENIOR_ID,
    0,
    1,
    0,
    0,
    1,
    40,
    'Moderate',
    JSON.stringify([
      'Keep reading glasses beside the bed and main chair.',
      'Use non-slip mats in the bathroom and install a grab bar near the shower.',
    ]),
    earlier
  );

  db.prepare(
    `insert into home_safety_assessments (
      id, senior_id, bathroom_safe, bedroom_safe, staircase_safe, kitchen_safe,
      hazards_found, recommendations, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uuid(),
    DEMO_SENIOR_ID,
    0,
    1,
    1,
    1,
    JSON.stringify(['Wet floor / missing grab bar in bathroom']),
    JSON.stringify(['Install a wall grab bar and anti-skid mat inside the bathroom.']),
    earlier
  );

  db.prepare(
    `insert into notification_logs (
      id, senior_id, target_role, category, title, body, is_demo_notification, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uuid(),
    DEMO_SENIOR_ID,
    'family',
    'checkin',
    'Morning check-in received',
    'Lakshmi Amma confirmed she is safe this morning.',
    1,
    earlier
  );
}

initSchema();
seedDatabase(false);

// SSE clients
const sseClients = new Set();
function broadcastUpdate(eventName, payload = {}) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify({ ...payload, ts: nowIso() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

function getSnapshot() {
  const profiles = db.prepare('select * from profiles').all();
  const seniorProfile = profiles.find((p) => p.role === 'senior');
  const familyProfile = profiles.find((p) => p.role === 'family');
  const responderProfile = profiles.find((p) => p.role === 'responder');

  const contacts = db
    .prepare('select * from emergency_contacts where senior_id = ? order by priority_order asc')
    .all(DEMO_SENIOR_ID);

  const incidentsRaw = db
    .prepare('select * from emergency_incidents where senior_id = ? order by created_at desc')
    .all(DEMO_SENIOR_ID);

  const eventsStmt = db.prepare(
    'select * from emergency_events where incident_id = ? order by created_at asc'
  );

  const incidents = incidentsRaw.map((inc) => ({
    ...inc,
    is_demo_simulated: Boolean(inc.is_demo_simulated),
    events: eventsStmt.all(inc.id),
  }));

  const fraudReports = db
    .prepare('select * from fraud_reports where senior_id = ? order by created_at desc')
    .all(DEMO_SENIOR_ID)
    .map((r) => ({
      ...r,
      indicators: JSON.parse(r.indicators || '[]'),
      notified_family: Boolean(r.notified_family),
    }));

  const medicationSchedules = db
    .prepare('select * from medication_schedules where senior_id = ? order by reminder_time asc')
    .all(DEMO_SENIOR_ID)
    .map((s) => ({ ...s, active: Boolean(s.active) }));

  const medicationLogs = db
    .prepare(
      `select ml.*, ms.name as medication_name
       from medication_logs ml
       left join medication_schedules ms on ms.id = ml.schedule_id
       where ml.senior_id = ?
       order by ml.logged_at desc
       limit 30`
    )
    .all(DEMO_SENIOR_ID);

  const checkins = db
    .prepare('select * from daily_checkins where senior_id = ? order by created_at desc limit 20')
    .all(DEMO_SENIOR_ID);

  const fallAssessments = db
    .prepare('select * from fall_assessments where senior_id = ? order by created_at desc limit 10')
    .all(DEMO_SENIOR_ID)
    .map((a) => ({
      ...a,
      previous_falls: Boolean(a.previous_falls),
      balance_problems: Boolean(a.balance_problems),
      walking_difficulties: Boolean(a.walking_difficulties),
      dizziness: Boolean(a.dizziness),
      vision_problems: Boolean(a.vision_problems),
      recommendations: JSON.parse(a.recommendations || '[]'),
    }));

  const homeSafetyAssessments = db
    .prepare('select * from home_safety_assessments where senior_id = ? order by created_at desc limit 10')
    .all(DEMO_SENIOR_ID)
    .map((h) => ({
      ...h,
      bathroom_safe: Boolean(h.bathroom_safe),
      bedroom_safe: Boolean(h.bedroom_safe),
      staircase_safe: Boolean(h.staircase_safe),
      kitchen_safe: Boolean(h.kitchen_safe),
      hazards_found: JSON.parse(h.hazards_found || '[]'),
      recommendations: JSON.parse(h.recommendations || '[]'),
    }));

  const notifications = db
    .prepare('select * from notification_logs where senior_id = ? order by created_at desc limit 30')
    .all(DEMO_SENIOR_ID)
    .map((n) => ({ ...n, is_demo_notification: Boolean(n.is_demo_notification) }));

  return {
    seniorProfile: { ...seniorProfile, responder_available: Boolean(seniorProfile.responder_available) },
    familyProfile: { ...familyProfile, responder_available: Boolean(familyProfile.responder_available) },
    responderProfile: { ...responderProfile, responder_available: Boolean(responderProfile.responder_available) },
    contacts,
    incidents,
    fraudReports,
    medicationSchedules,
    medicationLogs,
    checkins,
    fallAssessments,
    homeSafetyAssessments,
    notifications,
    backendMode: 'local-sqlite',
  };
}

// Rule-based Scam Fallback Analyzer
function analyzeScamRuleBased(rawText, imageName) {
  const lower = `${rawText || ''} ${imageName || ''}`.toLowerCase();
  const indicators = [];
  let score = 12;
  let category = 'General Message';

  const hasKseb = ['kseb', 'electricity', 'power', 'disconnect', 'വൈദ്യുതി', 'കറന്റ്'].some((k) =>
    lower.includes(k)
  );
  const hasBank = ['sbi', 'bank', 'kyc', 'account block', 'pan', 'aadhaar', 'pension', 'പെൻഷൻ'].some((k) =>
    lower.includes(k)
  );
  const hasUpi = ['upi', '@upi', '@ybl', '@okaxis', '@paytm', 'gpay', 'phonepe', 'pay ₹', 'rs.'].some(
    (k) => lower.includes(k)
  );
  const hasOtp = ['otp', 'pin', 'cvv', 'share code'].some((k) => lower.includes(k));
  const hasLink = /https?:\/\/|bit\.ly|\.in\/|quickpay|apk/i.test(lower);
  const hasUrgency = ['tonight', 'urgent', 'immediately', 'within', 'arrest', '9:30', 'ഉടൻ', 'രാത്രി'].some(
    (k) => lower.includes(k)
  );

  if (hasKseb) {
    category = 'Fake KSEB Disconnection Scam';
    score += 42;
    indicators.push('Claims KSEB electricity will be disconnected unless paid urgently');
  }
  if (hasBank) {
    category = category === 'General Message' ? 'Bank / Pension KYC Impersonation' : category;
    score += 32;
    indicators.push('Impersonates bank or government KYC/pension verification');
  }
  if (hasUpi) {
    score += 24;
    indicators.push('Requests direct UPI / payment handle transfer');
  }
  if (hasOtp) {
    score += 36;
    indicators.push('Asks for OTP, PIN, or confidential banking credentials');
  }
  if (hasLink) {
    score += 22;
    indicators.push('Contains suspicious unverified payment or download link');
  }
  if (hasUrgency) {
    score += 18;
    indicators.push('Creates false time pressure to stop you from calling family');
  }

  score = Math.min(99, score);
  const riskLevel = score >= 70 ? 'High Risk' : score >= 35 ? 'Suspicious' : 'Safe';

  if (indicators.length === 0) {
    indicators.push('No urgent payment links, OTP requests, or impersonation patterns detected');
  }

  const explanation =
    riskLevel === 'High Risk'
      ? `High likelihood of financial fraud (${category}). Official agencies like KSEB or banks never threaten same-night disconnection over personal links or ask for OTP/UPI transfers.`
      : riskLevel === 'Suspicious'
      ? 'This message shows suspicious patterns. Verify independently with your family before clicking links or sharing information.'
      : 'No scam indicators detected in this message. Stay cautious if anyone later asks for money or OTP.';

  const malayalamExplanation =
    riskLevel === 'High Risk'
      ? 'ശ്രദ്ധിക്കുക: ഇത് വ്യാജ സന്ദേശമാണ്. ഒരു കാരണവശാലും പണമോ OTP-യോ അയക്കരുത്. ലിങ്കുകളിൽ തൊടരുത്.'
      : riskLevel === 'Suspicious'
      ? 'ഈ സന്ദേശത്തിൽ സംശയാസ്പദമായ കാര്യങ്ങളുണ്ട്. പണം അയക്കുന്നതിന് മുൻപ് കുടുംബവുമായി സംസാരിക്കുക.'
      : 'ഈ സന്ദേശത്തിൽ തട്ടിപ്പ് ലക്ഷണങ്ങൾ കാണുന്നില്ല. എങ്കിലും OTP പങ്കിടരുത്.';

  const recommendedAction =
    riskLevel === 'High Risk'
      ? 'Do not click any link or pay. Notify family immediately and report to 1930 if contacted again.'
      : riskLevel === 'Suspicious'
      ? 'Confirm with Rahul or call the official office number directly before taking action.'
      : 'Safe to ignore or keep for reference.';

  return {
    riskScore: score,
    riskLevel,
    category,
    explanation,
    malayalamExplanation,
    indicators,
    recommendedAction,
    aiProvider: 'Rule-Based Fallback (Server GEMINI_API_KEY not configured)',
  };
}

// Rule-based Malayalam/English/Manglish Companion Fallback
function companionRuleBased(message) {
  const lower = (message || '').toLowerCase();

  if (
    ['help', 'fall', 'fell', 'pain', 'dizzy', 'chest', 'sos', 'emergency', 'വീണു', 'വേദന', 'സഹായം', 'vayya'].some(
      (k) => lower.includes(k)
    )
  ) {
    return {
      replyMl:
        'അമ്മേ, പേടിക്കരുത്! നിങ്ങൾക്ക് ബുദ്ധിമുട്ടുണ്ടെങ്കിൽ താഴെയുള്ള SOS ബട്ടൺ അമർത്തൂ. ഞാൻ രാഹുലിനെയും അയൽക്കാരെയും അറിയിക്കാം.',
      replyEn:
        'Amma, do not worry! If you need urgent help, please tap the Confirm SOS button below so we alert Rahul and nearby responders.',
      intent: 'emergency',
      suggestSos: true,
      suggestScamCheck: false,
      suggestMedication: false,
      provider: 'Rule-Based Fallback (Server GEMINI_API_KEY not configured)',
    };
  }

  if (
    ['scam', 'fake', 'kseb', 'otp', 'upi', 'police', 'arrest', 'bill', 'vyaja', 'വ്യാജ', 'ബിൽ', 'കറന്റ്'].some(
      (k) => lower.includes(k)
    )
  ) {
    return {
      replyMl:
        'അമ്മേ, KSEB ബില്ലോ ബാങ്കോ ഉടനെ പണം അയക്കാൻ പറയില്ല. സംശയമുള്ള സന്ദേശം Financial Shield-ൽ ഇട്ട് പരിശോധിക്കാം.',
      replyEn:
        'Amma, KSEB or banks never demand urgent UPI transfers or OTPs. Open Financial Shield to scan that message safely.',
      intent: 'scam',
      suggestSos: false,
      suggestScamCheck: true,
      suggestMedication: false,
      provider: 'Rule-Based Fallback (Server GEMINI_API_KEY not configured)',
    };
  }

  if (
    ['med', 'tablet', 'pill', 'bp', 'sugar', 'gulika', 'മരുന്ന്', 'ഗുളിക'].some((k) =>
      lower.includes(k)
    )
  ) {
    return {
      replyMl:
        'അമ്മേ, രാവിലെ 8:30-ന് Amlodipine 5mg ഗുളികയും രാത്രി 8:30-ന് Metformin ഗുളികയും കഴിക്കാൻ മറക്കരുത്. മരുന്ന് വിവരങ്ങൾ കാണണോ?',
      replyEn:
        'Amma, your schedule has Amlodipine 5mg at 8:30 AM and Metformin at 8:30 PM. Would you like to open Medication Reminders?',
      intent: 'medication',
      suggestSos: false,
      suggestScamCheck: false,
      suggestMedication: true,
      provider: 'Rule-Based Fallback (Server GEMINI_API_KEY not configured)',
    };
  }

  if (['sukham', 'well', 'fine', 'good', 'സുഖമാണ്', 'njan ok'].some((k) => lower.includes(k))) {
    return {
      replyMl: 'വളരെ സന്തോഷം അമ്മേ! നിങ്ങൾ സുരക്ഷിതയാണെന്ന് ഞാൻ രാഹുലിനെ അറിയിച്ചിട്ടുണ്ട്.',
      replyEn: 'Wonderful to hear, Amma! Remember to tap Safe Check-In so Rahul sees your update.',
      intent: 'general',
      suggestSos: false,
      suggestScamCheck: false,
      suggestMedication: false,
      provider: 'Rule-Based Fallback (Server GEMINI_API_KEY not configured)',
    };
  }

  return {
    replyMl:
      'ഞാൻ കേട്ടു അമ്മേ. എനിക്ക് മലയാളത്തിലും ഇംഗ്ലീഷിലും മംഗ്ലീഷിലും സഹായിക്കാൻ കഴിയും. മരുന്നിനെക്കുറിച്ചോ സംശയമുള്ള കോളുകളെക്കുറിച്ചോ ചോദിക്കൂ.',
    replyEn:
      'I am here, Amma. I understand Malayalam, English, and Manglish. Ask me about suspicious messages, medications, or help anytime.',
    intent: 'general',
    suggestSos: false,
    suggestScamCheck: false,
    suggestMedication: false,
    provider: 'Rule-Based Fallback (Server GEMINI_API_KEY not configured)',
  };
}

let lastAiError = null;
let lastAiProvider = null;

async function callServerGeminiJson(prompt, imageBase64 = null, imageMime = null) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const contentParts = [{ type: 'text', text: prompt }];
  if (imageBase64 && imageMime) {
    contentParts.push({ type: 'image', data: imageBase64, mime_type: imageMime });
  }

  const interactionsModels = [
    { model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Secure Server API)' },
    { model: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Secure Server API)' },
    { model: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Secure Server API)' },
    ...(imageBase64 ? [] : [{ model: 'gemma-4-26b-a4b-it', label: 'Gemma 4 26B (Secure Server API)' }]),
  ];

  // Primary: Interactions API v1 (with automatic multi-model fallback across Free Tier quotas)
  for (const candidate of interactionsModels) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          model: candidate.model,
          input: imageBase64 ? [{ type: 'user_input', content: contentParts }] : prompt,
          generation_config: { temperature: 0.3 },
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const outputs = (data?.steps || []).filter((s) => s.type === 'model_output');
        const rawText =
          data?.output_text ||
          outputs[outputs.length - 1]?.content?.find((c) => c.type === 'text')?.text ||
          '';
        const match = rawText.match(/\{[\s\S]*\}/);
        const cleaned = (match ? match[0] : rawText).trim();
        if (cleaned) {
          lastAiError = null;
          lastAiProvider = candidate.label;
          return { parsed: JSON.parse(cleaned), provider: candidate.label };
        }
      } else {
        const errText = await res.text().catch(() => '');
        lastAiError = `${candidate.model} HTTP ${res.status}: ${errText.slice(0, 140)}`;
        console.error(`Interactions API ${candidate.model} ${res.status}: ${errText.slice(0, 180)}`);
      }
    } catch (err) {
      lastAiError = `${candidate.model}: ${err instanceof Error ? err.message : 'Request failed'}`;
      console.error(`Interactions API ${candidate.model} failed:`, lastAiError);
    }
  }

  // Secondary: generateContent (gemini-flash-latest)
  const gcParts = [{ text: prompt }];
  if (imageBase64 && imageMime) {
    gcParts.push({ inline_data: { mime_type: imageMime, data: imageBase64 } });
  }

  const gcRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: gcParts }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!gcRes.ok) {
    const errText = await gcRes.text().catch(() => '');
    lastAiError = `gemini-flash-latest HTTP ${gcRes.status}: ${errText.slice(0, 140)}`;
    console.error(`Gemini generateContent ${gcRes.status}: ${errText.slice(0, 180)}`);
    throw new Error(`Gemini HTTP ${gcRes.status}`);
  }

  const gcData = await gcRes.json();
  const gcText = gcData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const match = gcText.match(/\{[\s\S]*\}/);
  const cleaned = (match ? match[0] : gcText).trim();
  lastAiError = null;
  lastAiProvider = 'Gemini Flash (Secure Server API)';
  return { parsed: JSON.parse(cleaned), provider: lastAiProvider };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 8 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  });
  res.end(JSON.stringify(data));
}

function normalizePhoneForCallMeBot(rawPhone) {
  const cleaned = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function getWhatsAppSettings() {
  const row = db.prepare('select * from whatsapp_config where id = ?').get('default');
  const envPhone = normalizePhoneForCallMeBot(process.env.CALLMEBOT_PHONE || '');
  const envKey = String(process.env.CALLMEBOT_API_KEY || '').trim();

  const rowPhone = normalizePhoneForCallMeBot(row?.phone || '');
  const rowKey = String(row?.api_key || '').trim();

  const phone = rowPhone || envPhone;
  const apiKey = rowKey || envKey;
  const enabled = row ? Boolean(row.enabled) : true;
  const source = rowPhone && rowKey ? 'dashboard' : envPhone && envKey ? 'env' : rowPhone || rowKey ? 'dashboard' : 'none';

  return {
    enabled,
    configured: Boolean(phone && apiKey),
    phone,
    apiKey,
    apiKeyMasked: apiKey
      ? apiKey.length > 4
        ? `${'*'.repeat(Math.max(3, apiKey.length - 4))}${apiKey.slice(-4)}`
        : '****'
      : '',
    source,
    lastSentAt: row?.last_sent_at || null,
    lastStatus: row?.last_status || null,
  };
}

function saveWhatsAppSettings({ phone, apiKey, enabled }) {
  const existing = db.prepare('select * from whatsapp_config where id = ?').get('default');
  const nextPhone = phone !== undefined ? normalizePhoneForCallMeBot(phone) : existing?.phone || '';
  const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
  const nextKey = trimmedKey ? trimmedKey : existing?.api_key || '';
  const nextEnabled = enabled !== undefined ? (enabled ? 1 : 0) : existing ? existing.enabled : 1;
  const ts = nowIso();

  if (existing) {
    db.prepare(
      'update whatsapp_config set phone = ?, api_key = ?, enabled = ?, updated_at = ? where id = ?'
    ).run(nextPhone, nextKey, nextEnabled, ts, 'default');
  } else {
    db.prepare(
      'insert into whatsapp_config (id, phone, api_key, enabled, updated_at) values (?, ?, ?, ?, ?)'
    ).run('default', nextPhone, nextKey, nextEnabled, ts);
  }
  return getWhatsAppSettings();
}

function formatEmergencyWhatsAppText({ eventType = 'alert', title, body, latitude = null, longitude = null }) {
  const senior = db.prepare('select full_name, location_label from profiles where id = ?').get(DEMO_SENIOR_ID);
  const lines = [
    `🚨 THUNA AI ${String(eventType).toUpperCase()} ALERT`,
    title || 'Emergency / Safety Problem Detected',
    body || '',
    senior ? `Senior: ${senior.full_name} (${senior.location_label})` : '',
  ];
  if (typeof latitude === 'number' && typeof longitude === 'number') {
    lines.push(`Location: https://maps.google.com/?q=${latitude},${longitude}`);
  }
  return lines.filter(Boolean).join('\n');
}

async function sendCallMeBotWhatsApp(text, override = {}) {
  const settings = getWhatsAppSettings();
  const phone = normalizePhoneForCallMeBot(override.phone || settings.phone);
  const apiKey = String(override.apiKey || settings.apiKey || '').trim();
  const enabled = override.force ? true : settings.enabled;

  if (!enabled) {
    return { ok: false, skipped: true, reason: 'WhatsApp alerts are paused in settings.' };
  }
  if (!phone || !apiKey) {
    return { ok: false, skipped: true, reason: 'CallMeBot phone or API key is not configured.' };
  }

  const endpoint = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
    phone
  )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apiKey)}`;

  const ts = nowIso();
  const existing = db.prepare('select * from whatsapp_config where id = ?').get('default');
  const recordAttempt = (statusText) => {
    if (existing) {
      db.prepare('update whatsapp_config set last_sent_at = ?, last_status = ?, updated_at = ? where id = ?').run(
        ts,
        statusText,
        ts,
        'default'
      );
    } else {
      db.prepare(
        'insert into whatsapp_config (id, phone, api_key, enabled, last_sent_at, last_status, updated_at) values (?, ?, ?, 1, ?, ?, ?)'
      ).run('default', phone, apiKey, ts, statusText, ts);
    }
  };

  try {
    const resp = await fetch(endpoint, { method: 'GET', signal: AbortSignal.timeout(9000) });
    const rawText = (await resp.text()).slice(0, 240);
    const ok = resp.ok && !/error|invalid|banned/i.test(rawText);
    const statusLabel = ok ? `Sent via CallMeBot (${resp.status})` : `CallMeBot error (${resp.status}): ${rawText}`;
    recordAttempt(statusLabel);
    return { ok, status: resp.status, detail: rawText || statusLabel };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'CallMeBot request failed';
    recordAttempt(`Error: ${msg}`);
    return { ok: false, detail: msg };
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;

  try {
    // Health
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        db: 'sqlite',
        geminiConfigured: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
        lastAiProvider,
        lastAiError,
      });
    }

    // SSE Realtime stream
    if (req.method === 'GET' && pathname === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      res.write('event: connected\ndata: {"ok":true}\n\n');
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    // Full persistent snapshot
    if (req.method === 'GET' && pathname === '/api/snapshot') {
      return sendJson(res, 200, getSnapshot());
    }

    // Demo Authentication
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const { email, role } = await readJsonBody(req);
      let user = null;
      if (email) {
        user = db.prepare('select * from profiles where email = ?').get(email.trim());
      } else if (role) {
        user = db.prepare('select * from profiles where role = ?').get(role);
      }
      if (!user) return sendJson(res, 401, { error: 'Invalid demo credentials' });
      return sendJson(res, 200, {
        user: { ...user, responder_available: Boolean(user.responder_available) },
      });
    }

    // Create Emergency Incident (with duplicate guard)
    if (req.method === 'POST' && pathname === '/api/incidents') {
      const { incidentType = 'sos', summary, latitude = null, longitude = null, locationNote = null, isDemoSimulated = false } =
        await readJsonBody(req);

      const existingActive = db
        .prepare(
          `select * from emergency_incidents
           where senior_id = ? and status in ('active', 'accepted', 'responding', 'arrived')
           order by created_at desc limit 1`
        )
        .get(DEMO_SENIOR_ID);

      if (existingActive) {
        const events = db
          .prepare('select * from emergency_events where incident_id = ? order by created_at asc')
          .all(existingActive.id);
        return sendJson(res, 200, {
          duplicatePrevented: true,
          incident: { ...existingActive, is_demo_simulated: Boolean(existingActive.is_demo_simulated), events },
        });
      }

      const id = uuid();
      const ts = nowIso();
      const cleanSummary =
        summary ||
        (incidentType === 'fall_unanswered'
          ? 'Unanswered simulated fall alert escalated to SOS'
          : 'Senior pressed Emergency SOS');

      db.prepare(
        `insert into emergency_incidents (
          id, senior_id, responder_id, incident_type, status, summary,
          latitude, longitude, location_note, is_demo_simulated, created_at, updated_at
        ) values (?, ?, null, ?, 'active', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        DEMO_SENIOR_ID,
        incidentType,
        cleanSummary,
        latitude,
        longitude,
        locationNote || 'Baker Junction, Kottayam',
        isDemoSimulated ? 1 : 0,
        ts,
        ts
      );

      db.prepare(
        'insert into emergency_events (id, incident_id, actor_id, actor_name, event_type, note, created_at) values (?, ?, ?, ?, ?, ?, ?)'
      ).run(uuid(), id, DEMO_SENIOR_ID, 'Lakshmi Amma', 'created', cleanSummary, ts);

      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        'all',
        'emergency',
        'URGENT: Emergency Alert Active',
        `${cleanSummary} (In-app demo notification — no external SMS sent)`,
        1,
        ts
      );

      broadcastUpdate('incident_created', { id });
      void sendCallMeBotWhatsApp(
        formatEmergencyWhatsAppText({
          eventType: incidentType === 'fall_unanswered' ? 'FALL' : 'SOS',
          title: 'URGENT: Emergency Alert Active',
          body: cleanSummary,
          latitude,
          longitude,
        })
      );
      return sendJson(res, 201, { snapshot: getSnapshot(), incidentId: id });
    }

    // Update Incident Status (Accept / Responding / Arrived / Resolved / Cancelled)
    const statusMatch = pathname.match(/^\/api\/incidents\/([^/]+)\/status$/);
    if (req.method === 'PATCH' && statusMatch) {
      const incidentId = statusMatch[1];
      const { status, actorRole, actorId, actorName, note } = await readJsonBody(req);
      const validStatuses = ['accepted', 'responding', 'arrived', 'resolved', 'cancelled'];
      if (!validStatuses.includes(status)) {
        return sendJson(res, 400, { error: 'Invalid status transition' });
      }

      const inc = db.prepare('select * from emergency_incidents where id = ?').get(incidentId);
      if (!inc) return sendJson(res, 404, { error: 'Incident not found' });

      // Role guard: only responder can accept/respond/arrive/resolve; senior/family can cancel false alarm
      if (['accepted', 'responding', 'arrived', 'resolved'].includes(status) && actorRole !== 'responder') {
        return sendJson(res, 403, { error: 'Only an authorized responder can update response status' });
      }

      const ts = nowIso();
      const responderId = actorRole === 'responder' ? actorId || DEMO_RESPONDER_ID : inc.responder_id;
      db.prepare(
        'update emergency_incidents set status = ?, responder_id = ?, updated_at = ? where id = ?'
      ).run(status, responderId, ts, incidentId);

      const defaultNotes = {
        accepted: 'Responder accepted the emergency request and received home access info.',
        responding: 'Responder is en route to Baker Junction, Kottayam.',
        arrived: 'Responder arrived at Lakshmi Amma’s home.',
        resolved: 'Incident resolved safely and senior confirmed well.',
        cancelled: 'False alarm cancelled by senior/family.',
      };

      db.prepare(
        'insert into emergency_events (id, incident_id, actor_id, actor_name, event_type, note, created_at) values (?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        incidentId,
        actorId || null,
        actorName || 'System',
        status,
        note || defaultNotes[status],
        ts
      );

      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        'all',
        'emergency_update',
        `Emergency Status: ${status.toUpperCase()}`,
        `${actorName || 'Responder'}: ${note || defaultNotes[status]} (In-app demo notification)`,
        1,
        ts
      );

      broadcastUpdate('incident_updated', { id: incidentId, status });
      return sendJson(res, 200, { snapshot: getSnapshot() });
    }

    // Financial Shield: Analyze Scam (Text or Uploaded Image)
    if (req.method === 'POST' && pathname === '/api/fraud-reports') {
      const { inputType = 'text', rawContent = '', imageBase64 = null, imageMime = null, imageName = null } =
        await readJsonBody(req);

      let analysis = null;
      try {
        const prompt = `Analyze this Kerala elder-safety ${inputType} submission for financial fraud (fake KSEB disconnection, bank impersonation, UPI fraud, OTP request, phishing links, urgency).
Text content: "${rawContent || '(See uploaded image)'}".
Return JSON ONLY:
{
  "riskScore": integer 0-100,
  "riskLevel": "Safe" | "Suspicious" | "High Risk",
  "category": string,
  "explanation": string,
  "malayalamExplanation": string,
  "indicators": string[],
  "recommendedAction": string
}`;
        const resObj = await callServerGeminiJson(prompt, imageBase64, imageMime);
        const aiResult = resObj?.parsed;
        if (aiResult && typeof aiResult.riskScore === 'number') {
          analysis = {
            riskScore: Math.max(0, Math.min(100, Math.round(aiResult.riskScore))),
            riskLevel: aiResult.riskLevel || 'Suspicious',
            category: aiResult.category || 'AI Scam Analysis',
            explanation: aiResult.explanation || '',
            malayalamExplanation: aiResult.malayalamExplanation || '',
            indicators: Array.isArray(aiResult.indicators) ? aiResult.indicators : [],
            recommendedAction: aiResult.recommendedAction || 'Verify with family before paying.',
            aiProvider: resObj.provider,
          };
        }
      } catch {
        analysis = null;
      }

      if (!analysis) {
        analysis = analyzeScamRuleBased(rawContent, imageName);
        if (process.env.GEMINI_API_KEY) {
          analysis.aiProvider = 'Rule-Based Fallback (AI API temporarily unavailable)';
        }
      }

      const id = uuid();
      const ts = nowIso();
      db.prepare(
        `insert into fraud_reports (
          id, senior_id, input_type, raw_content, image_name, risk_score,
          risk_level, category, explanation, malayalam_explanation,
          indicators, recommended_action, ai_provider, notified_family, created_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(
        id,
        DEMO_SENIOR_ID,
        inputType,
        rawContent || `[Uploaded Image: ${imageName || 'screenshot'}]`,
        imageName,
        analysis.riskScore,
        analysis.riskLevel,
        analysis.category,
        analysis.explanation,
        analysis.malayalamExplanation,
        JSON.stringify(analysis.indicators),
        analysis.recommendedAction,
        analysis.aiProvider,
        ts
      );

      broadcastUpdate('fraud_analyzed', { id });
      const created = db.prepare('select * from fraud_reports where id = ?').get(id);
      return sendJson(res, 201, {
        report: {
          ...created,
          indicators: JSON.parse(created.indicators),
          notified_family: Boolean(created.notified_family),
        },
        snapshot: getSnapshot(),
      });
    }

    // Notify Family of Fraud Report
    const notifyFraudMatch = pathname.match(/^\/api\/fraud-reports\/([^/]+)\/notify$/);
    if (req.method === 'POST' && notifyFraudMatch) {
      const reportId = notifyFraudMatch[1];
      const report = db.prepare('select * from fraud_reports where id = ?').get(reportId);
      if (!report) return sendJson(res, 404, { error: 'Fraud report not found' });

      const ts = nowIso();
      db.prepare('update fraud_reports set notified_family = 1 where id = ?').run(reportId);
      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        'family',
        'fraud',
        `Scam Alert Sent to Family (${report.risk_level}: ${report.risk_score}/100)`,
        `${report.category} — ${report.explanation} (In-app demo notification)`,
        1,
        ts
      );

      broadcastUpdate('fraud_notified', { reportId });
      void sendCallMeBotWhatsApp(
        formatEmergencyWhatsAppText({
          eventType: 'FRAUD',
          title: `Scam Alert (${report.risk_level}: ${report.risk_score}/100)`,
          body: `${report.category} — ${report.explanation}`,
        })
      );
      return sendJson(res, 200, { snapshot: getSnapshot() });
    }

    // Ambient Voice Suspicion Detection -> Auto-Notify Family
    if (req.method === 'POST' && pathname === '/api/ambient-alert') {
      const { transcript = '', sourceMode = 'ambient_mic' } = await readJsonBody(req);
      if (!transcript.trim()) {
        return sendJson(res, 400, { error: 'Transcript required' });
      }

      const lower = transcript.toLowerCase();
      const isDistress = ['help', 'fell', 'fall', 'pain', 'dizzy', 'സഹായം', 'സഹായിക്കൂ', 'വീണു', 'വേദന'].some((k) =>
        lower.includes(k)
      );

      let analysis = null;
      try {
        const prompt = `Analyze this live ambient microphone transcript heard near an elderly citizen in Kerala for fraud coercion or personal distress:
Transcript: "${transcript}"
Return JSON ONLY:
{
  "isSuspicious": boolean,
  "riskScore": integer 0-100,
  "riskLevel": "Safe" | "Suspicious" | "High Risk",
  "category": string,
  "explanation": string,
  "malayalamExplanation": string,
  "indicators": string[],
  "recommendedAction": string
}`;
        const resObj = await callServerGeminiJson(prompt);
        const ai = resObj?.parsed;
        if (ai && typeof ai.riskScore === 'number') {
          analysis = {
            isSuspicious: Boolean(ai.isSuspicious ?? ai.riskScore >= 55),
            riskScore: Math.max(0, Math.min(100, Math.round(ai.riskScore))),
            riskLevel: ai.riskLevel || (ai.riskScore >= 70 ? 'High Risk' : 'Suspicious'),
            category: `Ambient Voice: ${ai.category || 'Suspicious Speech'}`,
            explanation: ai.explanation || `Detected suspicious spoken audio: "${transcript}"`,
            malayalamExplanation:
              ai.malayalamExplanation ||
              'ശ്രദ്ധിക്കുക: സംശയാസ്പദമായ സംഭാഷണം കണ്ടെത്തി. കുടുംബത്തെ അറിയിച്ചിട്ടുണ്ട്.',
            indicators: Array.isArray(ai.indicators) ? ai.indicators : [`Spoken phrase: "${transcript}"`],
            recommendedAction: ai.recommendedAction || 'Do not share OTP or transfer money; family has been alerted.',
            aiProvider: resObj.provider,
          };
        }
      } catch {
        analysis = null;
      }

      if (!analysis) {
        const fallback = analyzeScamRuleBased(transcript, null);
        const distressScore = isDistress ? 90 : fallback.riskScore;
        const level = distressScore >= 70 ? 'High Risk' : distressScore >= 35 ? 'Suspicious' : 'Safe';
        analysis = {
          isSuspicious: isDistress || distressScore >= 35,
          riskScore: distressScore,
          riskLevel: level,
          category: isDistress
            ? 'Ambient Voice: Possible Distress / Help Call'
            : `Ambient Voice: ${fallback.category}`,
          explanation: isDistress
            ? `Distress phrase detected in ambient audio: "${transcript}"`
            : fallback.explanation,
          malayalamExplanation: isDistress
            ? 'അമ്മേ, സഹായം ആവശ്യമുണ്ടോ? കുടുംബത്തെ ഉടൻ അറിയിച്ചിട്ടുണ്ട്.'
            : fallback.malayalamExplanation,
          indicators: isDistress
            ? [`Detected spoken distress phrase: "${transcript}"`]
            : fallback.indicators,
          recommendedAction: isDistress
            ? 'Call Lakshmi Amma immediately or check Emergency SOS.'
            : fallback.recommendedAction,
          aiProvider: process.env.GEMINI_API_KEY
            ? 'Rule-Based Fallback (AI API temporarily unavailable)'
            : fallback.aiProvider,
        };
      }

      const id = uuid();
      const ts = nowIso();
      db.prepare(
        `insert into fraud_reports (
          id, senior_id, input_type, raw_content, image_name, risk_score,
          risk_level, category, explanation, malayalam_explanation,
          indicators, recommended_action, ai_provider, notified_family, created_at
        ) values (?, ?, 'text', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        DEMO_SENIOR_ID,
        `[Ambient Voice • ${sourceMode}] ${transcript}`,
        null,
        analysis.riskScore,
        analysis.riskLevel,
        analysis.category,
        analysis.explanation,
        analysis.malayalamExplanation,
        JSON.stringify(analysis.indicators),
        analysis.recommendedAction,
        analysis.aiProvider,
        analysis.isSuspicious ? 1 : 0,
        ts
      );

      if (analysis.isSuspicious) {
        db.prepare(
          'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          uuid(),
          DEMO_SENIOR_ID,
          'family',
          'ambient_voice',
          `URGENT: Ambient Voice Suspicion (${analysis.riskLevel})`,
          `Heard near Amma's phone: "${transcript}" — ${analysis.explanation}`,
          1,
          ts
        );
        void sendCallMeBotWhatsApp(
          formatEmergencyWhatsAppText({
            eventType: 'AMBIENT VOICE',
            title: `Suspicious Speech Detected (${analysis.riskLevel})`,
            body: `Heard: "${transcript}" — ${analysis.explanation}`,
          })
        );
      }

      broadcastUpdate('ambient_voice_alert', { id, isSuspicious: analysis.isSuspicious });
      const created = db.prepare('select * from fraud_reports where id = ?').get(id);
      return sendJson(res, 201, {
        isSuspicious: analysis.isSuspicious,
        report: {
          ...created,
          indicators: JSON.parse(created.indicators),
          notified_family: Boolean(created.notified_family),
        },
        snapshot: getSnapshot(),
      });
    }

    // Immediate Fall Detection Family Alert (before SOS escalation finishes)
    if (req.method === 'POST' && pathname === '/api/fall-alert') {
      const { delaySeconds = 30, source = 'Fall Sensor' } = await readJsonBody(req);
      const ts = nowIso();
      const title = 'URGENT: Potential Fall Detected';
      const body = `${source} triggered on Lakshmi Amma’s phone (${delaySeconds}s check-in active before SOS escalation).`;

      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(uuid(), DEMO_SENIOR_ID, 'family', 'fall_alert', title, body, 1, ts);

      broadcastUpdate('fall_detected', { delaySeconds, source });
      void sendCallMeBotWhatsApp(
        formatEmergencyWhatsAppText({
          eventType: 'FALL DETECTED',
          title,
          body,
        })
      );
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Malayalam / English / Manglish AI Companion
    if (req.method === 'POST' && pathname === '/api/companion') {
      const { message = '', context = '' } = await readJsonBody(req);
      let reply = null;

      try {
        const prompt = `You are THUNA, a calm, respectful Malayalam/English/Manglish elder safety companion in Kerala.
User said: "${message}"
Recent context: "${context}"
Never silently trigger SOS—if the user mentions feeling unwell, falling, or needing urgent help, set suggestSos=true so the UI offers an explicit Confirm SOS button.
Return JSON ONLY:
{
  "replyMl": string (short warm Malayalam reply),
  "replyEn": string (clear English translation),
  "intent": "help" | "emergency" | "scam" | "medication" | "general",
  "suggestSos": boolean,
  "suggestScamCheck": boolean,
  "suggestMedication": boolean
}`;
        const resObj = await callServerGeminiJson(prompt);
        const ai = resObj?.parsed;
        if (ai && ai.replyMl) {
          reply = {
            replyMl: ai.replyMl,
            replyEn: ai.replyEn || '',
            intent: ai.intent || 'general',
            suggestSos: Boolean(ai.suggestSos),
            suggestScamCheck: Boolean(ai.suggestScamCheck),
            suggestMedication: Boolean(ai.suggestMedication),
            provider: resObj.provider,
          };
        }
      } catch {
        reply = null;
      }

      if (!reply) {
        reply = companionRuleBased(message);
        if (process.env.GEMINI_API_KEY) {
          reply.provider = 'Rule-Based Fallback (AI API temporarily unavailable)';
        }
      }

      return sendJson(res, 200, reply);
    }

    // Server-side Malayalam TTS via Gemini 3.8 Flash TTS (when GEMINI_API_KEY is configured)
    if (req.method === 'POST' && pathname === '/api/ai/tts') {
      const { text = '', style = 'warm, gentle, clear Kerala Malayalam elder-friendly voice' } =
        await readJsonBody(req);
      const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        return sendJson(res, 200, { audioBase64: null, fallback: true, provider: 'browser-fallback' });
      }
      let lastTtsStatus = 502;
      for (const ttsModel of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']) {
        const ttsRes = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            model: ttsModel,
            input: [
              {
                type: 'user_input',
                content: [
                  {
                    type: 'text',
                    text,
                    annotations: [{ type: 'speech_metadata', style }],
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: 'Kore' }] },
          }),
        });
        lastTtsStatus = ttsRes.status;
        if (!ttsRes.ok) continue;
        const ttsData = await ttsRes.json();
        const outputs = (ttsData?.steps || []).filter((s) => s.type === 'model_output');
        const audioPart = outputs
          .flatMap((o) => o.content || [])
          .find((c) => c.type === 'audio' && c.data);
        const b64 = ttsData?.output_audio?.data || audioPart?.data;
        if (b64) {
          return sendJson(res, 200, {
            audioBase64: b64,
            mimeType: ttsData?.output_audio?.mime_type || audioPart?.mime_type || 'audio/wav',
            provider: ttsModel,
          });
        }
      }
      return sendJson(res, 502, { error: `Gemini TTS HTTP ${lastTtsStatus}`, fallback: true });
    }

    // Daily Check-in
    if (req.method === 'POST' && pathname === '/api/checkins') {
      const { status = 'safe', channel = 'button', note = 'Senior confirmed safe' } =
        await readJsonBody(req);
      const ts = nowIso();
      db.prepare(
        'insert into daily_checkins (id, senior_id, status, channel, note, created_at) values (?, ?, ?, ?, ?, ?)'
      ).run(uuid(), DEMO_SENIOR_ID, status, channel, note, ts);

      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        'family',
        'checkin',
        'Daily Check-In Confirmed',
        `Lakshmi Amma confirmed she is safe (${channel}). (In-app demo notification)`,
        1,
        ts
      );

      broadcastUpdate('checkin_created', {});
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Add Medication Schedule
    if (req.method === 'POST' && pathname === '/api/medications') {
      const { name, dosage, reminderTime } = await readJsonBody(req);
      if (!name || !dosage || !reminderTime) {
        return sendJson(res, 400, { error: 'Name, dosage, and reminder time are required' });
      }
      const ts = nowIso();
      db.prepare(
        'insert into medication_schedules (id, senior_id, name, dosage, reminder_time, active, created_at) values (?, ?, ?, ?, ?, 1, ?)'
      ).run(uuid(), DEMO_SENIOR_ID, name.trim(), dosage.trim(), reminderTime.trim(), ts);

      broadcastUpdate('med_updated', {});
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Log Medication Action (taken / skipped / snoozed)
    const medLogMatch = pathname.match(/^\/api\/medications\/([^/]+)\/log$/);
    if (req.method === 'POST' && medLogMatch) {
      const scheduleId = medLogMatch[1];
      const { status, note = '' } = await readJsonBody(req);
      if (!['taken', 'skipped', 'snoozed'].includes(status)) {
        return sendJson(res, 400, { error: 'Invalid medication status' });
      }
      const sched = db.prepare('select * from medication_schedules where id = ?').get(scheduleId);
      if (!sched) return sendJson(res, 404, { error: 'Medication not found' });

      const ts = nowIso();
      db.prepare(
        'insert into medication_logs (id, schedule_id, senior_id, status, note, logged_at) values (?, ?, ?, ?, ?, ?)'
      ).run(uuid(), scheduleId, DEMO_SENIOR_ID, status, note || `${sched.name} marked ${status}`, ts);

      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        'family',
        'medication',
        `Medication ${status.toUpperCase()}: ${sched.name}`,
        `${sched.name} (${sched.dosage}) marked ${status}. (In-app demo notification)`,
        1,
        ts
      );

      broadcastUpdate('med_logged', { scheduleId, status });
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Smart Pill Dispenser Hardware Webhook & Demo Event
    if (req.method === 'POST' && pathname === '/api/pill-dispenser/event') {
      const {
        deviceId = 'THUNA-BOX-01',
        slotLabel = 'Slot 1',
        scheduleId = null,
        eventType = 'dispensed_and_taken',
      } = await readJsonBody(req);

      const sched = scheduleId
        ? db.prepare('select * from medication_schedules where id = ?').get(scheduleId)
        : db.prepare('select * from medication_schedules where senior_id = ? order by reminder_time asc limit 1').get(DEMO_SENIOR_ID);

      if (!sched) {
        return sendJson(res, 404, { error: 'No medication schedule found for dispenser slot' });
      }

      const isMissed = eventType === 'missed_dose';
      const medStatus = isMissed ? 'skipped' : 'taken';
      const ts = nowIso();
      const noteText = isMissed
        ? `Smart Pill Dispenser (${deviceId} • ${slotLabel}): Scheduled dose not taken within window`
        : `Smart Pill Dispenser (${deviceId} • ${slotLabel}): Compartment opened & ${sched.name} taken`;

      db.prepare(
        'insert into medication_logs (id, schedule_id, senior_id, status, note, logged_at) values (?, ?, ?, ?, ?, ?)'
      ).run(uuid(), sched.id, DEMO_SENIOR_ID, medStatus, noteText, ts);

      db.prepare(
        'insert into notification_logs (id, senior_id, target_role, category, title, body, is_demo_notification, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        'family',
        'pill_dispenser',
        isMissed
          ? `Missed Dose Alert (${deviceId}): ${sched.name}`
          : `Smart Pill Dispenser: ${sched.name} Taken`,
        `${noteText} (In-app notification)`,
        1,
        ts
      );

      broadcastUpdate('pill_dispenser_event', { deviceId, slotLabel, scheduleId: sched.id, status: medStatus });
      if (isMissed) {
        void sendCallMeBotWhatsApp(
          formatEmergencyWhatsAppText({
            eventType: 'MEDICATION',
            title: `Missed Dose Alert (${deviceId}): ${sched.name}`,
            body: noteText,
          })
        );
      }
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Save Fall Risk Assessment
    if (req.method === 'POST' && pathname === '/api/fall-assessments') {
      const { previousFalls, balanceProblems, walkingDifficulties, dizziness, visionProblems } =
        await readJsonBody(req);
      const flags = [previousFalls, balanceProblems, walkingDifficulties, dizziness, visionProblems];
      const count = flags.filter(Boolean).length;
      const riskScore = count * 20;
      const riskLevel = riskScore >= 60 ? 'High' : riskScore >= 30 ? 'Moderate' : 'Low';
      const recommendations = [];
      if (previousFalls) recommendations.push('Schedule a physician review and keep SOS easily reachable.');
      if (balanceProblems || walkingDifficulties)
        recommendations.push('Use a walker or cane indoors and remove loose floor rugs.');
      if (dizziness) recommendations.push('Stand up slowly from bed and stay hydrated.');
      if (visionProblems) recommendations.push('Increase hallway night-lighting and keep glasses nearby.');
      if (recommendations.length === 0)
        recommendations.push('Maintain light daily walking and routine vision checks.');

      const ts = nowIso();
      db.prepare(
        `insert into fall_assessments (
          id, senior_id, previous_falls, balance_problems, walking_difficulties,
          dizziness, vision_problems, risk_score, risk_level, recommendations, created_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        previousFalls ? 1 : 0,
        balanceProblems ? 1 : 0,
        walkingDifficulties ? 1 : 0,
        dizziness ? 1 : 0,
        visionProblems ? 1 : 0,
        riskScore,
        riskLevel,
        JSON.stringify(recommendations),
        ts
      );

      broadcastUpdate('fall_assessed', {});
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Save Home Safety Assessment
    if (req.method === 'POST' && pathname === '/api/home-safety') {
      const { bathroomSafe, bedroomSafe, staircaseSafe, kitchenSafe } = await readJsonBody(req);
      const hazards = [];
      const recs = [];
      if (!bathroomSafe) {
        hazards.push('Bathroom slippery floor or missing grab bars');
        recs.push('Install bathroom grab rails and non-slip rubber mats.');
      }
      if (!bedroomSafe) {
        hazards.push('Bedroom poor night lighting or obstructed bedside path');
        recs.push('Add a warm motion-sensor night light next to the bed.');
      }
      if (!staircaseSafe) {
        hazards.push('Staircase missing handrail or uneven steps');
        recs.push('Ensure sturdy handrails on both sides of steps.');
      }
      if (!kitchenSafe) {
        hazards.push('Kitchen high-shelf strain or wet floor hazard');
        recs.push('Move daily utensils to waist height and keep floor dry.');
      }
      if (recs.length === 0) recs.push('All checked home rooms meet basic fall-safety guidelines.');

      const ts = nowIso();
      db.prepare(
        `insert into home_safety_assessments (
          id, senior_id, bathroom_safe, bedroom_safe, staircase_safe, kitchen_safe,
          hazards_found, recommendations, created_at
        ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        uuid(),
        DEMO_SENIOR_ID,
        bathroomSafe ? 1 : 0,
        bedroomSafe ? 1 : 0,
        staircaseSafe ? 1 : 0,
        kitchenSafe ? 1 : 0,
        JSON.stringify(hazards),
        JSON.stringify(recs),
        ts
      );

      broadcastUpdate('home_safety_assessed', {});
      return sendJson(res, 201, { snapshot: getSnapshot() });
    }

    // Responder Availability Toggle
    if (req.method === 'PATCH' && pathname === '/api/responder/availability') {
      const { available } = await readJsonBody(req);
      db.prepare('update profiles set responder_available = ? where id = ?').run(
        available ? 1 : 0,
        DEMO_RESPONDER_ID
      );
      broadcastUpdate('responder_updated', { available: Boolean(available) });
      return sendJson(res, 200, { snapshot: getSnapshot() });
    }

    // CallMeBot WhatsApp Configuration & Alert Relay
    if (req.method === 'GET' && pathname === '/api/whatsapp/config') {
      const { apiKey: _hidden, ...publicConfig } = getWhatsAppSettings();
      return sendJson(res, 200, publicConfig);
    }

    if (req.method === 'POST' && pathname === '/api/whatsapp/config') {
      const { phone, apiKey, enabled } = await readJsonBody(req);
      const saved = saveWhatsAppSettings({ phone, apiKey, enabled });
      const { apiKey: _hidden, ...publicConfig } = saved;
      return sendJson(res, 200, publicConfig);
    }

    if (req.method === 'POST' && pathname === '/api/whatsapp/test') {
      const { phone, apiKey, message } = await readJsonBody(req);
      if (phone || apiKey) {
        saveWhatsAppSettings({ phone, apiKey, enabled: true });
      }
      const text =
        message ||
        formatEmergencyWhatsAppText({
          eventType: 'TEST',
          title: 'WhatsApp Emergency Link Active',
          body: 'Test alert from THUNA AI: SOS, falls, ambient threats, and missed doses will message this WhatsApp number automatically.',
        });
      const result = await sendCallMeBotWhatsApp(text, { force: true });
      const { apiKey: _hidden, ...publicConfig } = getWhatsAppSettings();
      return sendJson(res, result.ok ? 200 : 400, { ...result, config: publicConfig });
    }

    if (req.method === 'POST' && pathname === '/api/whatsapp/notify') {
      const { eventType = 'alert', title, body, latitude = null, longitude = null } = await readJsonBody(req);
      const text = formatEmergencyWhatsAppText({ eventType, title, body, latitude, longitude });
      const result = await sendCallMeBotWhatsApp(text);
      const { apiKey: _hidden, ...publicConfig } = getWhatsAppSettings();
      return sendJson(res, 200, { ...result, config: publicConfig });
    }

    // Admin-Only Demo Reset
    if (req.method === 'POST' && pathname === '/api/admin/reset-demo') {
      const { adminPin } = await readJsonBody(req);
      if (adminPin !== 'THUNA-ADMIN-2026') {
        return sendJson(res, 403, { error: 'Invalid administrator PIN' });
      }
      seedDatabase(true);
      broadcastUpdate('demo_reset', {});
      return sendJson(res, 200, { snapshot: getSnapshot() });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Endpoint not found' });
    }

    // Serve static frontend bundle (dist/) for production / Render deployment
    if (req.method === 'GET' && fs.existsSync(DIST_DIR)) {
      const safeRel = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
      let targetPath = path.join(DIST_DIR, safeRel);
      if (!targetPath.startsWith(DIST_DIR) || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
        targetPath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(targetPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(targetPath).pipe(res);
      return;
    }

    return sendJson(res, 404, { error: 'Not found (run npm run build to generate dist/)' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`THUNA MVP SQLite/Realtime server listening on http://${HOST}:${PORT}`);
});
