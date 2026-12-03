import React, { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  MessageSquare,
  ShieldAlert,
  Activity,
  Pill,
  PhoneCall,
  CheckCircle2,
  ArrowLeft,
  Mic,
  MicOff,
  Volume2,
  Upload,
  Send,
  Loader2,
  Bell,
  Clock,
  ShieldCheck,
  MapPin,
  Watch,
  X,
  Sparkles,
  Box,
  Radio,
  Landmark,
  Users,
  Calendar,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { IncidentTimeline, formatDateTime } from '@/components/IncidentTimeline';
import type { CompanionReply, FraudReport, ThunaWorkspaceSnapshot } from '@/types/thuna';
import {
  addMedicationSchedule,
  analyzeScamSubmission,
  askMalayalamCompanion,
  logMedicationAction,
  notifyFamilyAboutFraud,
  recordDailyCheckin,
  reportAmbientVoiceSuspicion,
  reportFallDetectedAlert,
  submitFallAssessment,
  submitHomeSafetyAssessment,
  triggerEmergencyIncident,
  triggerSmartDispenserEvent,
  updateEmergencyStatus,
} from '@/services/thunaApi';
import {
  connectWearableBleSensor,
  isSpeechRecognitionAvailable,
  isSuspiciousAmbientSpeech,
  playChime,
  speakAssistantResponse,
  startVoiceRecognition,
  triggerBrowserMedicationNotification,
} from '@/services/browserSpeech';

type SeniorTab =
  | 'home'
  | 'companion'
  | 'shield'
  | 'fall'
  | 'medications'
  | 'schemes'
  | 'social'
  | 'call';

interface SchemeItem {
  id: string;
  titleMl: string;
  titleEn: string;
  authority: string;
  benefit: string;
  eligibilityReason: string;
  deadlineLabel: string;
  urgency: 'due_soon' | 'monthly' | 'available';
  voiceMl: string;
  helpline?: string;
}

const ELIGIBLE_SCHEMES: SchemeItem[] = [
  {
    id: 'kerala-pension',
    titleMl: 'കേരള വയോജന പെൻഷൻ (IGNOAPS)',
    titleEn: 'Kerala Social Security / Old Age Pension',
    authority: 'Kerala LSGD • Kottayam Municipality',
    benefit: '₹1,600 monthly pension credited directly to bank/cooperative account.',
    eligibilityReason: 'Eligible: Kerala senior citizen resident (60+)',
    deadlineLabel: 'Annual Biometric Mustering (Jeevan Pramaan / Akshaya) Due',
    urgency: 'due_soon',
    voiceMl:
      'അമ്മേ, കേരള വയോജന പെൻഷന്റെ വാർഷിക മസ്റ്ററിംഗ് അക്ഷയ കേന്ദ്രം വഴി പൂർത്തിയാക്കാൻ ഓർമ്മിപ്പിക്കുന്നു.',
  },
  {
    id: 'vayomithram',
    titleMl: 'വയോമിത്രം മൊബൈൽ ക്ലിനിക്',
    titleEn: 'Vayomithram Free Healthcare & Medicines',
    authority: 'Kerala Social Security Mission',
    benefit: 'Free mobile doctor visits, BP/Diabetes medicines, and palliative support at home.',
    eligibilityReason: 'Eligible: Senior citizen (65+) in Municipal area',
    deadlineLabel: 'Next Kottayam Ward Clinic: 2nd Wednesday, 10:00 AM',
    urgency: 'monthly',
    voiceMl:
      'അമ്മേ, വയോമിത്രം സൗജന്യ മെഡിക്കൽ ക്യാമ്പ് അടുത്ത ബുധനാഴ്ച രാവിലെ പത്ത് മണിക്ക് വാർഡിൽ ഉണ്ടായിരിക്കും.',
  },
  {
    id: 'kasp-pmjay-70',
    titleMl: 'കാരുണ്യ KASP & PM-JAY 70+ ആരോഗ്യ ഇൻഷുറൻസ്',
    titleEn: 'Karunya (KASP) / Vaya Vandana 70+ Health Cover',
    authority: 'State Health Agency Kerala & NHA',
    benefit: 'Up to ₹5,00,000/year free cashless hospital treatment for seniors.',
    eligibilityReason: 'Eligible: Senior Citizen Health Coverage (Aadhaar e-KYC)',
    deadlineLabel: 'Check & Download Vaya Vandana E-Card via Akshaya',
    urgency: 'due_soon',
    voiceMl:
      'അമ്മേ, അഞ്ച് ലക്ഷം രൂപയുടെ സൗജന്യ ചികിത്സയ്ക്കായി കാരുണ്യ അല്ലെങ്കിൽ ആയുഷ്മാൻ വയോവന്ദന കാർഡ് അക്ഷയ വഴി പുതുക്കാം.',
  },
  {
    id: 'elderline-14567',
    titleMl: 'ദേശീയ വയോജന ഹെൽപ്പ്‌ലൈൻ (14567)',
    titleEn: 'Elderline 14567 Support & Pension Helpdesk',
    authority: 'Ministry of Social Justice & Kerala Social Justice Dept',
    benefit: 'Free toll-free guidance on pension delays, legal rights, and senior care.',
    eligibilityReason: 'Available to all Senior Citizens 24×7',
    deadlineLabel: 'Toll-Free Helpline: Call 14567 anytime',
    urgency: 'available',
    voiceMl:
      'അമ്മേ, പെൻഷൻ വിവരങ്ങൾക്കോ സർക്കാർ സഹായങ്ങൾക്കോ 14567 എന്ന നമ്പറിൽ സൗജന്യമായി വിളിക്കാം.',
    helpline: '14567',
  },
  {
    id: 'pakalveedu-daycare',
    titleMl: 'പകൽവീട് & സായംപ്രഭ വയോജന കേന്ദ്രം',
    titleEn: 'Pakalveedu / Sayamprabha Senior Day Care',
    authority: 'Kottayam Municipality & Kudumbashree',
    benefit: 'Daytime fellowship, nutritious meals, games, newspapers, and health checks.',
    eligibilityReason: 'Eligible: Senior living alone in Baker Junction ward',
    deadlineLabel: 'Open Mon–Sat • 9:30 AM – 4:00 PM',
    urgency: 'available',
    voiceMl:
      'അമ്മേ, ബേക്കർ ജംഗ്ഷൻ വാർഡിലെ പകൽവീട്ടിൽ പകൽ സമയത്ത് കൂട്ടുകാരുമൊത്ത് സമയം ചെലവഴിക്കാനും ഭക്ഷണത്തിനും സൗകര്യമുണ്ട്.',
  },
];

interface SocialEventItem {
  id: string;
  titleMl: string;
  titleEn: string;
  organizer: string;
  schedule: string;
  place: string;
}

const SOCIAL_EVENTS: SocialEventItem[] = [
  {
    id: 'pakalveedu-tea',
    titleMl: 'പകൽവീട് പ്രഭാത ചായയും പത്രവായനയും',
    titleEn: 'Morning Tea & Newspaper Circle',
    organizer: 'Baker Junction Senior Club',
    schedule: 'Tue & Fri • 9:30 AM',
    place: 'Baker Junction Community Hall (350m)',
  },
  {
    id: 'kudumbashree-sabha',
    titleMl: 'കുടുംബശ്രീ വയോജന കൂട്ടായ്മ',
    titleEn: 'Kudumbashree Vayojana Sabha & Songs',
    organizer: 'Bindu M. & Ayalkoottam Unit #14',
    schedule: 'Thursday • 4:30 PM',
    place: 'Thirunakkara Ward Centre (600m)',
  },
  {
    id: 'chair-yoga',
    titleMl: 'ലളിതമായ ചെയർ യോഗ & ശ്വസന വ്യായാമം',
    titleEn: 'Gentle Chair Yoga & Breathing Group',
    organizer: 'Vayomithram Wellness Volunteers',
    schedule: 'Daily • 7:30 AM',
    place: 'Radha Teacher’s Courtyard / Online Audio',
  },
];

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  reply?: CompanionReply;
}

export function SeniorApp({
  snapshot,
  onSnapshotUpdate,
  onNotify,
}: {
  snapshot: ThunaWorkspaceSnapshot;
  onSnapshotUpdate: (next: ThunaWorkspaceSnapshot) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [tab, setTab] = useState<SeniorTab>('home');

  // SOS & Location
  const [sosBusy, setSosBusy] = useState(false);
  const [shareLocation, setShareLocation] = useState(true);

  // Financial Shield
  const [scamText, setScamText] = useState('');
  const [scamImage, setScamImage] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [scamLoading, setScamLoading] = useState(false);
  const [latestFraud, setLatestFraud] = useState<FraudReport | null>(snapshot.fraudReports[0] || null);
  const [notifyBusy, setNotifyBusy] = useState(false);

  // Malayalam AI Companion
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [recHandle, setRecHandle] = useState<{ stop: () => void } | null>(null);
  const [speechNotice, setSpeechNotice] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([
    {
      id: 'init',
      role: 'assistant',
      text: 'നമസ്കാരം ലക്ഷ്മി അമ്മേ! ഇന്ന് സുഖമാണോ? രാവിലത്തെ മരുന്ന് കഴിച്ചോ? എന്തെങ്കിലും സഹായം വേണോ?',
      reply: {
        replyMl:
          'നമസ്കാരം ലക്ഷ്മി അമ്മേ! ഇന്ന് സുഖമാണോ? രാവിലത്തെ മരുന്ന് കഴിച്ചോ? എന്തെങ്കിലും സഹായം വേണോ?',
        replyEn:
          'Hello Lakshmi Amma! How are you feeling today? Did you take your medicine, or do you need any help?',
        intent: 'general',
        suggestSos: false,
        suggestScamCheck: false,
        suggestMedication: false,
        provider: 'THUNA Assistant',
      },
    },
  ]);

  // Fall Prevention & Simulated Fall Sensor
  const [fallTab, setFallTab] = useState<'sensor' | 'prevention'>('sensor');
  const [fallDelaySec, setFallDelaySec] = useState(10);
  const [fallCountdown, setFallCountdown] = useState<number | null>(null);
  const [prevFalls, setPrevFalls] = useState(false);
  const [balanceProb, setBalanceProb] = useState(true);
  const [walkDiff, setWalkDiff] = useState(false);
  const [dizziness, setDizziness] = useState(false);
  const [visionProb, setVisionProb] = useState(true);
  const [bathSafe, setBathSafe] = useState(false);
  const [bedSafe, setBedSafe] = useState(true);
  const [stairSafe, setStairSafe] = useState(true);
  const [kitchenSafe, setKitchenSafe] = useState(true);
  const [savingAssessment, setSavingAssessment] = useState(false);

  // Medication Reminders & Smart Pill Dispenser
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medTime, setMedTime] = useState('14:00');
  const [medBusy, setMedBusy] = useState(false);
  const [dispenserBusy, setDispenserBusy] = useState(false);
  const [selectedDispenserMedId, setSelectedDispenserMedId] = useState<string>(
    snapshot.medicationSchedules[0]?.id || ''
  );
  const [showWebhookInfo, setShowWebhookInfo] = useState(false);

  // Ambient Voice Threat Detection (Explicit Opt-In)
  const [ambientArmed, setAmbientArmed] = useState(false);
  const [ambientTranscript, setAmbientTranscript] = useState('');
  const [ambientBusy, setAmbientBusy] = useState(false);
  const [ambientStatusNote, setAmbientStatusNote] = useState(
    'Off • Tap to arm continuous scam & distress listening'
  );
  const [ambientAlertBanner, setAmbientAlertBanner] = useState<string | null>(null);
  const ambientRecognizerRef = useRef<{ stop: () => void } | null>(null);
  const ambientLastAlertRef = useRef<number>(0);
  const ambientBusyRef = useRef(false);

  // Power-Button Digital Assistant Pop-Over, Phone Accelerometer Fall Detection & Wearable Check-In
  const [assistOpen, setAssistOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (window.location.search.includes('assist=1')) return true;
    try {
      return !window.sessionStorage.getItem('thuna_senior_greeted');
    } catch {
      return true;
    }
  });
  const [phoneMotionArmed, setPhoneMotionArmed] = useState(false);
  const [liveGForce, setLiveGForce] = useState('1.00');
  const [tapAnywhereArmed, setTapAnywhereArmed] = useState(false);
  const [wearableStatus, setWearableStatus] = useState<string>('Demo Smart Band • 74 BPM');
  const [wearableBusy, setWearableBusy] = useState(false);

  // Govt Schemes & Social Connection State
  const [schemeReminders, setSchemeReminders] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('thuna_scheme_reminders');
      return raw ? (JSON.parse(raw) as string[]) : ['kerala-pension', 'vayomithram', 'kasp-pmjay-70'];
    } catch {
      return ['kerala-pension', 'vayomithram', 'kasp-pmjay-70'];
    }
  });
  const [joinedSocialEvents, setJoinedSocialEvents] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('thuna_social_events');
      return raw ? (JSON.parse(raw) as string[]) : ['pakalveedu-tea'];
    } catch {
      return ['pakalveedu-tea'];
    }
  });
  const [socialBusy, setSocialBusy] = useState(false);
  const [urgentPopup, setUrgentPopup] = useState<{
    kind: 'sos' | 'ambient' | 'fraud' | 'medication';
    badge: string;
    titleMl: string;
    titleEn: string;
    body: string;
    detail?: string;
  } | null>(null);
  const fallAlertSpokenRef = useRef(false);

  const activeIncident = snapshot.incidents.find((inc) =>
    ['active', 'accepted', 'responding', 'arrived'].includes(inc.status)
  );
  const latestCheckin = snapshot.checkins[0];

  // Proactive greeting & wellness question on initial Senior entry
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let alreadyGreeted = false;
    try {
      alreadyGreeted = Boolean(window.sessionStorage.getItem('thuna_senior_greeted'));
      if (!alreadyGreeted) {
        window.sessionStorage.setItem('thuna_senior_greeted', '1');
      }
    } catch {
      // Ignore storage failures
    }
    if (!alreadyGreeted || window.location.search.includes('assist=1')) {
      playChime('chime');
      void speakAssistantResponse(
        'നമസ്കാരം ലക്ഷ്മി അമ്മേ! ഇന്ന് സുഖമാണോ? രാവിലത്തെ മരുന്ന് കഴിച്ചോ? എന്തെങ്കിലും സഹായം വേണോ?',
        'Hello Lakshmi Amma! How are you feeling today? Did you take your medicine, or do you need any help?'
      );
    }
  }, []);

  // Power-Button Assist shortcut (Alt + A) and side-menu trigger
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        playChime('chime');
        setAssistOpen(true);
      }
    };
    const onOpenAssistEvent = () => {
      playChime('chime');
      setAssistOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('thuna:open-assist', onOpenAssistEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('thuna:open-assist', onOpenAssistEvent);
    };
  }, []);

  // Real Phone Accelerometer Fall Detection (DeviceMotionEvent)
  useEffect(() => {
    if (!phoneMotionArmed || typeof window === 'undefined') return undefined;
    let freeFallSeenAt = 0;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const magMs2 = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      const g = magMs2 / 9.81;
      setLiveGForce(g.toFixed(2));

      const now = Date.now();
      if (g < 0.35) {
        freeFallSeenAt = now;
      }
      if (g > 2.6 || (freeFallSeenAt && now - freeFallSeenAt < 1200 && g > 1.8)) {
        freeFallSeenAt = 0;
        setPhoneMotionArmed(false);
        setFallCountdown((prev) => (prev === null ? fallDelaySec : prev));
        onNotify('Phone accelerometer detected a sudden drop/impact!');
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [phoneMotionArmed, fallDelaySec, onNotify]);

  // Countdown for Demo Fall Sensor -> Escalates to SOS if unanswered
  useEffect(() => {
    if (fallCountdown === null) {
      fallAlertSpokenRef.current = false;
      return undefined;
    }
    if (!fallAlertSpokenRef.current) {
      fallAlertSpokenRef.current = true;
      playChime('alert');
      void speakAssistantResponse(
        'അമ്മേ, വീണോ? നിങ്ങൾക്ക് കുഴപ്പമില്ലേ?',
        'Potential fall detected! Tap I Am Okay or Send SOS Now.'
      );
      void reportFallDetectedAlert({
        delaySeconds: fallCountdown,
        source: 'Fall Sensor',
      })
        .then((res) => onSnapshotUpdate(res.snapshot))
        .catch(() => {
          // Non-blocking: local countdown continues cleanly
        });
    }
    if (fallCountdown <= 0) {
      setFallCountdown(null);
      handleTriggerSos('fall_unanswered', 'Unanswered simulated fall alert escalated to Emergency SOS', true);
      return undefined;
    }
    const timer = setTimeout(() => setFallCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [fallCountdown]);

  async function captureOptionalLocation(): Promise<{
    latitude: number | null;
    longitude: number | null;
    locationNote: string;
  }> {
    if (!shareLocation || typeof navigator === 'undefined' || !navigator.geolocation) {
      return {
        latitude: null,
        longitude: null,
        locationNote: snapshot.seniorProfile.location_label,
      };
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            locationNote: `${snapshot.seniorProfile.location_label} (GPS shared with permission)`,
          }),
        () =>
          resolve({
            latitude: snapshot.seniorProfile.latitude,
            longitude: snapshot.seniorProfile.longitude,
            locationNote: `${snapshot.seniorProfile.location_label} (Saved home location)`,
          }),
        { timeout: 2500 }
      );
    });
  }

  async function handleTriggerSos(
    incidentType: 'sos' | 'fall_unanswered' = 'sos',
    summary = 'Lakshmi Amma pressed Emergency SOS',
    isDemoSimulated = false
  ) {
    if (sosBusy) return;
    setSosBusy(true);
    try {
      const loc = await captureOptionalLocation();
      const res = await triggerEmergencyIncident({
        incidentType,
        summary,
        latitude: loc.latitude,
        longitude: loc.longitude,
        locationNote: loc.locationNote,
        isDemoSimulated,
      });
      if (res.duplicatePrevented) {
        onNotify('An active emergency alert is already open.');
      } else if (res.snapshot) {
        onSnapshotUpdate(res.snapshot);
        playChime('alert');
        setUrgentPopup({
          kind: 'sos',
          badge: incidentType === 'fall_unanswered' ? 'UNANSWERED FALL • SOS SENT' : 'EMERGENCY SOS DISPATCHED',
          titleMl: 'സഹായ സന്ദേശം അയച്ചിട്ടുണ്ട്',
          titleEn: 'Emergency Help Is On The Way',
          body: summary,
          detail: `Alerted ${snapshot.familyProfile.full_name} & ${snapshot.responderProfile.full_name} (${loc.locationNote}).`,
        });
        onNotify('Emergency SOS sent to Family & Community Responders.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send SOS', true);
    } finally {
      setSosBusy(false);
    }
  }

  async function handleCancelSos() {
    if (!activeIncident) return;
    setSosBusy(true);
    try {
      const res = await updateEmergencyStatus(activeIncident.id, {
        status: 'cancelled',
        actorRole: 'senior',
        actorId: snapshot.seniorProfile.id,
        actorName: snapshot.seniorProfile.full_name,
        note: 'False alarm cancelled by Lakshmi Amma',
      });
      onSnapshotUpdate(res.snapshot);
      onNotify('False alarm cancelled.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to cancel alert', true);
    } finally {
      setSosBusy(false);
    }
  }

  async function handleSafeCheckin() {
    try {
      const res = await recordDailyCheckin({
        status: 'safe',
        channel: 'Senior Home Button',
        note: 'Confirmed safe ("സുഖമാണ്")',
      });
      onSnapshotUpdate(res.snapshot);
      onNotify('Safe check-in saved and shared with Rahul.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Check-in failed', true);
    }
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setScamImage({ base64, mime: file.type || 'image/png', name: file.name });
    };
    reader.readAsDataURL(file);
  }

  async function handleAnalyzeScam(e: React.FormEvent) {
    e.preventDefault();
    if (!scamText.trim() && !scamImage) return;
    setScamLoading(true);
    try {
      const res = await analyzeScamSubmission({
        inputType: scamImage ? 'image' : 'text',
        rawContent: scamText.trim(),
        imageBase64: scamImage?.base64 || null,
        imageMime: scamImage?.mime || null,
        imageName: scamImage?.name || null,
      });
      setLatestFraud(res.report);
      onSnapshotUpdate(res.snapshot);
      if (res.report.risk_level === 'High Risk' || res.report.risk_level === 'Suspicious') {
        playChime('alert');
        setUrgentPopup({
          kind: 'fraud',
          badge: `SCAM SHIELD • ${res.report.risk_level.toUpperCase()} (${res.report.risk_score}/100)`,
          titleMl: 'വ്യാജ സന്ദേശ മുന്നറിയിപ്പ്!',
          titleEn: res.report.category,
          body: res.report.explanation,
          detail: res.report.malayalam_explanation,
        });
      }
      if (res.report.risk_level === 'High Risk' && !res.report.notified_family) {
        try {
          const notifiedRes = await notifyFamilyAboutFraud(res.report.id);
          onSnapshotUpdate(notifiedRes.snapshot);
          setLatestFraud((prev) => (prev ? { ...prev, notified_family: true } : prev));
        } catch {
          // Manual Notify Family button remains available
        }
      }
      onNotify(`Scam analysis complete: ${res.report.risk_level} (${res.report.risk_score}/100)`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Analysis failed', true);
    } finally {
      setScamLoading(false);
    }
  }

  async function handleNotifyFamilyFraud() {
    if (!latestFraud) return;
    setNotifyBusy(true);
    try {
      const res = await notifyFamilyAboutFraud(latestFraud.id);
      onSnapshotUpdate(res.snapshot);
      setLatestFraud((prev) => (prev ? { ...prev, notified_family: true } : prev));
      onNotify('Family notified of this suspicious message (in-app alert persisted).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Notification failed', true);
    } finally {
      setNotifyBusy(false);
    }
  }

  async function handleSendChat(textOverride?: string) {
    const msg = (textOverride ?? chatInput).trim();
    if (!msg || chatBusy) return;
    if (!textOverride) setChatInput('');
    setSpeechNotice('');

    setChatHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: msg }]);
    setChatBusy(true);
    try {
      const reply = await askMalayalamCompanion({ message: msg });
      setChatHistory((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: reply.replyMl, reply },
      ]);
      const spoken = await speakAssistantResponse(reply.replyMl, reply.replyEn);
      if (spoken.spokeEnglishFallback) {
        setSpeechNotice(
          'Spoke English audio aloud (Windows desktop lacks a Malayalam voice pack; add server GEMINI_API_KEY for native Malayalam TTS or run on Android).'
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Assistant error', true);
    } finally {
      setChatBusy(false);
    }
  }

  async function handleArmPhoneAccelerometer() {
    if (phoneMotionArmed) {
      setPhoneMotionArmed(false);
      return;
    }
    const dm = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof dm?.requestPermission === 'function') {
      try {
        const perm = await dm.requestPermission();
        if (perm !== 'granted') {
          onNotify('Motion sensor permission denied by device.', true);
          return;
        }
      } catch {
        onNotify('Could not request motion sensor permission.', true);
        return;
      }
    }
    setPhoneMotionArmed(true);
    onNotify('Phone fall accelerometer armed! Drop/shake detection active.');
  }

  async function handleWearableCheckin(mode: 'ble' | 'demo') {
    setWearableBusy(true);
    try {
      let note = 'Wearable band check-in • 74 BPM • Normal';
      if (mode === 'ble') {
        const ble = await connectWearableBleSensor();
        setWearableStatus(`${ble.deviceName} • ${ble.heartRateBpm} BPM`);
        note = `${ble.deviceName} BLE check-in • ${ble.heartRateBpm} BPM • Normal`;
      } else {
        setWearableStatus('Demo Smart Band • 74 BPM (Synced)');
      }
      const res = await recordDailyCheckin({
        status: 'safe',
        channel: 'wearable_sensor',
        note,
      });
      onSnapshotUpdate(res.snapshot);
      playChime('chime');
      onNotify(`Wearable check-in saved (${note}). Family notified.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Wearable check-in failed', true);
    } finally {
      setWearableBusy(false);
    }
  }

  function handleVoiceMic() {
    if (listening && recHandle) {
      recHandle.stop();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionAvailable()) {
      setSpeechNotice('Voice input is not supported in this browser; please type below.');
      return;
    }
    setSpeechNotice('');
    setListening(true);
    const handle = startVoiceRecognition({
      lang: 'ml-IN',
      onResult: (transcript, isFinal) => {
        setChatInput(transcript);
        if (isFinal && transcript) {
          setListening(false);
          handleSendChat(transcript);
        }
      },
      onError: (msg) => {
        setListening(false);
        setSpeechNotice(`Voice input unavailable (${msg}). You can type in Malayalam, English, or Manglish.`);
      },
      onEnd: () => setListening(false),
    });
    setRecHandle(handle);
  }

  async function handleSaveAssessments() {
    setSavingAssessment(true);
    try {
      await submitFallAssessment({
        previousFalls: prevFalls,
        balanceProblems: balanceProb,
        walkingDifficulties: walkDiff,
        dizziness,
        visionProblems: visionProb,
      });
      const res = await submitHomeSafetyAssessment({
        bathroomSafe: bathSafe,
        bedroomSafe: bedSafe,
        staircaseSafe: stairSafe,
        kitchenSafe: kitchenSafe,
      });
      onSnapshotUpdate(res.snapshot);
      onNotify('Fall-risk and home safety assessments saved to database.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save assessment', true);
    } finally {
      setSavingAssessment(false);
    }
  }

  async function handleAddMedication(e: React.FormEvent) {
    e.preventDefault();
    if (!medName.trim() || !medDosage.trim()) return;
    setMedBusy(true);
    try {
      const res = await addMedicationSchedule({
        name: medName.trim(),
        dosage: medDosage.trim(),
        reminderTime: medTime,
      });
      onSnapshotUpdate(res.snapshot);
      setMedName('');
      setMedDosage('');
      onNotify('Medication schedule saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add medication', true);
    } finally {
      setMedBusy(false);
    }
  }

  async function handleMedAction(scheduleId: string, status: 'taken' | 'skipped' | 'snoozed') {
    setMedBusy(true);
    try {
      const res = await logMedicationAction(scheduleId, { status });
      onSnapshotUpdate(res.snapshot);
      onNotify(`Medication marked as ${status}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to log medication', true);
    } finally {
      setMedBusy(false);
    }
  }

  async function handleSmartDispenserTrigger(eventType: 'dispensed_and_taken' | 'missed_dose') {
    setDispenserBusy(true);
    try {
      const targetId = selectedDispenserMedId || snapshot.medicationSchedules[0]?.id;
      const idx = Math.max(
        0,
        snapshot.medicationSchedules.findIndex((m) => m.id === targetId)
      );
      const slotLabel = `Slot ${idx + 1}`;
      const res = await triggerSmartDispenserEvent({
        deviceId: 'THUNA-BOX-01',
        slotLabel,
        scheduleId: targetId,
        eventType,
      });
      onSnapshotUpdate(res.snapshot);
      playChime(eventType === 'missed_dose' ? 'alert' : 'chime');
      if (eventType === 'missed_dose') {
        setUrgentPopup({
          kind: 'medication',
          badge: `SMART PILL DISPENSER • ${slotLabel.toUpperCase()}`,
          titleMl: 'മരുന്ന് കഴിക്കാൻ മറന്നു!',
          titleEn: 'Missed Medication Dose Alert',
          body: `THUNA-BOX-01 (${slotLabel}) detected an uncollected scheduled dose and alerted ${snapshot.familyProfile.full_name}.`,
          detail: 'Please take your scheduled medicine or tap to contact family.',
        });
      }
      onNotify(
        eventType === 'missed_dose'
          ? `Missed dose alert from THUNA-BOX-01 (${slotLabel}) sent to Family.`
          : `Smart Pill Dispenser (${slotLabel}): Medicine taken — Family notified!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Smart dispenser event failed', true);
    } finally {
      setDispenserBusy(false);
    }
  }

  async function handleAmbientDetection(
    transcript: string,
    sourceMode: 'ambient_mic' | 'demo_audio'
  ) {
    const cleaned = transcript.trim();
    if (!cleaned || ambientBusyRef.current) return;
    const now = Date.now();
    if (sourceMode === 'ambient_mic' && now - ambientLastAlertRef.current < 4500) {
      return;
    }
    ambientLastAlertRef.current = now;
    ambientBusyRef.current = true;
    setAmbientTranscript(cleaned);
    setAmbientBusy(true);
    setAmbientStatusNote('Analyzing suspicious speech & notifying family...');
    try {
      const res = await reportAmbientVoiceSuspicion({
        transcript: cleaned,
        sourceMode,
      });
      onSnapshotUpdate(res.snapshot);
      if (res.isSuspicious) {
        playChime('alert');
        const warningMl =
          'ശ്രദ്ധിക്കുക! സംശയാസ്പദമായ സംസാരം കണ്ടെത്തി. കുടുംബത്തെ ഉടൻ അറിയിച്ചിട്ടുണ്ട്.';
        const warningEn = res.report.explanation;
        setAmbientAlertBanner(
          `${res.report.category} (${res.report.risk_level}) — Family alerted automatically.`
        );
        setUrgentPopup({
          kind: 'ambient',
          badge: `AMBIENT VOICE ALERT • ${res.report.risk_level.toUpperCase()}`,
          titleMl: 'സംശയാസ്പദമായ ശബ്ദം കണ്ടെത്തി!',
          titleEn: res.report.category,
          body: res.report.explanation,
          detail: `Heard: "${cleaned}" — ${snapshot.familyProfile.full_name} has been notified automatically.`,
        });
        setAmbientStatusNote(
          ambientArmed
            ? 'Family Alerted • Listening continues'
            : 'Family Alerted automatically'
        );
        onNotify(
          `Ambient Voice Alert: ${res.report.category} — Family notified immediately!`,
          true
        );
        void speakAssistantResponse(warningMl, warningEn);
      } else {
        setAmbientStatusNote(
          ambientArmed
            ? 'Listening continuously (ml-IN / en-IN)...'
            : 'Safe • No threat detected'
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Ambient analysis failed', true);
      setAmbientStatusNote(
        ambientArmed ? 'Listening continuously (ml-IN / en-IN)...' : 'Off • Tap to arm'
      );
    } finally {
      ambientBusyRef.current = false;
      setAmbientBusy(false);
    }
  }

  useEffect(() => {
    if (!ambientArmed) {
      ambientRecognizerRef.current?.stop();
      ambientRecognizerRef.current = null;
      return;
    }

    if (!isSpeechRecognitionAvailable()) {
      setAmbientArmed(false);
      setAmbientStatusNote('Live mic unsupported in this browser — use Demo Audio triggers below');
      onNotify(
        'Browser speech recognition is unavailable here. Use the Demo Ambient Audio triggers below.',
        true
      );
      return;
    }

    setAmbientStatusNote('Listening continuously (ml-IN / en-IN)...');
    const handle = startVoiceRecognition({
      lang: 'ml-IN',
      continuous: true,
      onResult: (transcript, isFinal) => {
        setAmbientTranscript(transcript);
        if (isSuspiciousAmbientSpeech(transcript) && (isFinal || transcript.trim().length >= 14)) {
          void handleAmbientDetection(transcript, 'ambient_mic');
        }
      },
      onError: (msg) => {
        setAmbientStatusNote(`Mic issue: ${msg}`);
        setAmbientArmed(false);
      },
      onEnd: () => {
        setAmbientArmed(false);
      },
    });

    ambientRecognizerRef.current = handle;
    return () => {
      handle?.stop();
      ambientRecognizerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientArmed]);

  function toggleSchemeReminder(scheme: SchemeItem) {
    const exists = schemeReminders.includes(scheme.id);
    const next = exists
      ? schemeReminders.filter((id) => id !== scheme.id)
      : [...schemeReminders, scheme.id];
    setSchemeReminders(next);
    try {
      window.localStorage.setItem('thuna_scheme_reminders', JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
    if (!exists) {
      playChime('chime');
      onNotify(`Reminder active for ${scheme.titleEn}.`);
    } else {
      onNotify(`Reminder paused for ${scheme.titleEn}.`);
    }
  }

  async function handleShareSchemeWithFamily(scheme: SchemeItem) {
    setSocialBusy(true);
    try {
      const res = await recordDailyCheckin({
        status: 'safe',
        channel: 'Govt Scheme Reminder',
        note: `Amma asked Rahul to help with: ${scheme.titleEn} (${scheme.deadlineLabel})`,
      });
      onSnapshotUpdate(res.snapshot);
      onNotify(`Shared "${scheme.titleEn}" reminder with ${snapshot.familyProfile.full_name}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to share scheme reminder', true);
    } finally {
      setSocialBusy(false);
    }
  }

  function toggleJoinSocialEvent(ev: SocialEventItem) {
    const exists = joinedSocialEvents.includes(ev.id);
    const next = exists
      ? joinedSocialEvents.filter((id) => id !== ev.id)
      : [...joinedSocialEvents, ev.id];
    setJoinedSocialEvents(next);
    try {
      window.localStorage.setItem('thuna_social_events', JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
    if (!exists) {
      playChime('chime');
      onNotify(`Joined meetup: ${ev.titleEn} (${ev.schedule}).`);
    } else {
      onNotify(`Cancelled RSVP for ${ev.titleEn}.`);
    }
  }

  async function handleSendSocialGreeting(targetLabel: string, messageText: string) {
    setSocialBusy(true);
    try {
      const res = await recordDailyCheckin({
        status: 'safe',
        channel: 'Social Connection',
        note: `${targetLabel}: ${messageText}`,
      });
      onSnapshotUpdate(res.snapshot);
      playChime('chime');
      onNotify(`Greeting sent to ${targetLabel}!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send greeting', true);
    } finally {
      setSocialBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 sm:space-y-6 pb-24">
      {/* Sub-tab Back Navigation only (clean top on Senior Home) */}
      {tab !== 'home' && (
        <div>
          <Button variant="outline" size="sm" className="min-h-[44px]" onClick={() => setTab('home')}>
            <ArrowLeft className="h-4 w-4" />
            Back to Senior Home
          </Button>
        </div>
      )}

      {/* Active Emergency Banner (Always Visible Across Senior Tabs) */}
      {activeIncident && (
        <div className="animate-enter rounded-2xl border-2 border-red-600 bg-red-50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Badge variant="danger">EMERGENCY ACTIVE • {activeIncident.status.toUpperCase()}</Badge>
              <h2 className="mt-1.5 text-xl font-bold text-red-900 font-malayalam">
                സഹായ സന്ദേശം അയച്ചിട്ടുണ്ട് • Help Is On The Way
              </h2>
              <p className="text-sm text-red-800">{activeIncident.summary}</p>
            </div>
            <Button variant="outline" onClick={handleCancelSos} disabled={sosBusy}>
              Cancel False Alarm
            </Button>
          </div>
          <IncidentTimeline incident={activeIncident} />
        </div>
      )}

      {/* TAB 1: SENIOR CITIZEN HOME */}
      {tab === 'home' && (
        <div className="space-y-6">
          {/* Greeting + Safety Status */}
          <Card className="border-zinc-200">
            <CardContent className="p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-500">
                  {snapshot.seniorProfile.location_label}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A0A0A] font-malayalam">
                  നമസ്കാരം, {snapshot.seniorProfile.malayalam_name || snapshot.seniorProfile.full_name}
                </h1>
                <p className="text-base text-zinc-600">
                  Hello {snapshot.seniorProfile.full_name} • Everything is monitored for your safety.
                </p>
              </div>

              <div className="flex flex-col items-stretch sm:items-end gap-2.5 w-full sm:w-auto">
                <div className="flex justify-start sm:justify-end">
                  {activeIncident ? (
                    <Badge variant="danger" className="text-sm px-3.5 py-1">
                      Emergency Active ({activeIncident.status})
                    </Badge>
                  ) : (
                    <Badge variant="safe" className="text-sm px-3.5 py-1">
                      <ShieldCheck className="h-4 w-4" />
                      സുരക്ഷിതമാണ് • Safe
                    </Badge>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-[44px] w-full sm:w-auto justify-center"
                  onClick={handleSafeCheckin}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Tap Safe Check-In ({latestCheckin ? formatDateTime(latestCheckin.created_at) : 'Today'})
                </Button>
                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 w-full sm:w-auto">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="min-h-[44px] h-auto py-2 whitespace-normal text-left sm:text-center w-full sm:w-auto"
                    disabled={wearableBusy}
                    onClick={() => handleWearableCheckin('demo')}
                  >
                    <Watch className="h-4 w-4 shrink-0" />
                    <span>Wearable Check-In ({wearableStatus})</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-[44px] w-full sm:w-auto"
                    disabled={wearableBusy}
                    onClick={() => handleWearableCheckin('ble')}
                  >
                    Pair BLE Sensor
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Ambient Voice Threat Detection Card */}
          <Card className={ambientAlertBanner ? 'border-2 border-red-600' : 'border border-zinc-200'}>
            <CardContent className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Radio className={`h-4 w-4 shrink-0 ${ambientArmed ? 'text-emerald-700 animate-pulse' : 'text-[#0A0A0A]'}`} />
                    <span className="text-sm font-extrabold text-[#0A0A0A]">
                      Ambient Voice Guard (ചുറ്റുപാടുമുള്ള ശബ്ദ സുരക്ഷ)
                    </span>
                    <Badge
                      variant={
                        ambientAlertBanner ? 'danger' : ambientArmed ? 'safe' : 'outline'
                      }
                    >
                      {ambientAlertBanner
                        ? 'Suspicion Alert Sent'
                        : ambientArmed
                        ? 'Listening Live'
                        : 'Standby'}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-600">
                    Explicit opt-in only • Listens for phone scam pressure (OTP, KSEB, Digital Arrest) or distress cries and alerts family automatically.
                  </p>
                </div>

                <Button
                  size="sm"
                  variant={ambientArmed ? 'danger' : 'default'}
                  className="min-h-[44px] w-full sm:w-auto shrink-0"
                  disabled={ambientBusy}
                  onClick={() => {
                    if (ambientArmed) {
                      setAmbientArmed(false);
                      setAmbientStatusNote('Stopped • Tap to arm continuous scam & distress listening');
                    } else {
                      setAmbientAlertBanner(null);
                      setAmbientArmed(true);
                    }
                  }}
                >
                  {ambientArmed ? (
                    <>
                      <MicOff className="h-4 w-4 shrink-0" />
                      Listening • Tap to Stop
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4 shrink-0" />
                      Arm Ambient Voice Guard
                    </>
                  )}
                </Button>
              </div>

              {(ambientArmed || ambientTranscript || ambientAlertBanner) && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0A0A0A]">{ambientStatusNote}</span>
                    {ambientBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-600" />}
                  </div>
                  {ambientTranscript && (
                    <p className="text-xs text-zinc-700 italic break-words">
                      Heard: &ldquo;{ambientTranscript}&rdquo;
                    </p>
                  )}
                  {ambientAlertBanner && (
                    <p className="text-xs font-bold text-red-700">
                      {ambientAlertBanner}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-1 border-t border-zinc-100 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Demo Ambient Audio (for noisy rooms)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-[44px] w-full justify-start text-left"
                    disabled={ambientBusy}
                    onClick={() =>
                      handleAmbientDetection(
                        'Sir your KSEB power will be disconnected tonight unless you share the OTP and UPI PIN immediately',
                        'demo_audio'
                      )
                    }
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                    <span>Simulate Speakerphone Scam</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-[44px] w-full justify-start text-left"
                    disabled={ambientBusy}
                    onClick={() =>
                      handleAmbientDetection(
                        'അയ്യോ വീണുപോയി, വേഗം സഹായിക്കണേ, നെഞ്ച് വേദന ഉണ്ട്',
                        'demo_audio'
                      )
                    }
                  >
                    <AlertOctagon className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>Simulate Distress Cry</span>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Large SOS Action */}
          <Card className="border-2 border-[#0A0A0A] bg-[#0A0A0A] text-white">
            <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <h2 className="text-2xl font-extrabold font-malayalam">
                  അടിയന്തര സഹായം (Emergency SOS)
                </h2>
                <p className="text-sm text-zinc-300">
                  Alerts Rahul (Dubai) and nearby Kudumbashree responders immediately.
                </p>
                <label className="inline-flex items-center justify-center sm:justify-start gap-2 text-xs text-zinc-300 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareLocation}
                    onChange={(e) => setShareLocation(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-500 shrink-0"
                  />
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>Include GPS location with permission</span>
                </label>
              </div>

              <Button
                size="xl"
                variant="danger"
                disabled={sosBusy || Boolean(activeIncident)}
                onClick={() => handleTriggerSos('sos')}
                className="w-full sm:w-auto min-w-[210px] text-lg font-extrabold"
              >
                {sosBusy ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <AlertOctagon className="h-6 w-6" />
                )}
                {activeIncident ? 'SOS ACTIVE' : 'PRESS FOR SOS'}
              </Button>
            </CardContent>
          </Card>

          {/* 5 Primary Senior Feature Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setTab('companion')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2"
            >
              <MessageSquare className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">തുണയോട് സംസാരിക്കൂ</div>
              <div className="text-base font-semibold text-zinc-800">Talk to Thuna</div>
              <p className="text-xs text-zinc-500">Malayalam, English &amp; Manglish voice assistant</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('shield')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2"
            >
              <ShieldAlert className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">വ്യാജ സന്ദേശം പരിശോധിക്കൂ</div>
              <div className="text-base font-semibold text-zinc-800">Check Suspicious Message</div>
              <p className="text-xs text-zinc-500">Paste SMS or upload screenshot for AI scam check</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('fall')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2"
            >
              <Activity className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">വീഴ്ച സുരക്ഷ</div>
              <div className="text-base font-semibold text-zinc-800">Fall Safety</div>
              <p className="text-xs text-zinc-500">Prevention checklist &amp; demo fall sensor</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('medications')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2"
            >
              <Pill className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">മരുന്ന് ഓർമ്മപ്പെടുത്തൽ</div>
              <div className="text-base font-semibold text-zinc-800">Medication Reminders</div>
              <p className="text-xs text-zinc-500">
                {snapshot.medicationSchedules.length} scheduled • Mark taken, skipped, or snooze
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('schemes')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2"
            >
              <Landmark className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">സർക്കാർ പദ്ധതികൾ</div>
              <div className="text-base font-semibold text-zinc-800">Govt Schemes &amp; Reminders</div>
              <p className="text-xs text-zinc-500">
                {ELIGIBLE_SCHEMES.length} eligible Kerala &amp; Central programs • {schemeReminders.length} reminders on
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('social')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2"
            >
              <Users className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">സാമൂഹിക കൂട്ടായ്മ</div>
              <div className="text-base font-semibold text-zinc-800">Social Connection</div>
              <p className="text-xs text-zinc-500">
                Talk to Rahul, neighbours &amp; join {SOCIAL_EVENTS.length} local senior meetups
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('call')}
              className="rounded-2xl border border-zinc-200 bg-white p-6 text-left hover:border-black transition-all cursor-pointer space-y-2 sm:col-span-2 lg:col-span-3"
            >
              <PhoneCall className="h-7 w-7 text-[#0A0A0A]" />
              <div className="text-xl font-bold text-[#0A0A0A] font-malayalam">കുടുംബത്തെ വിളിക്കൂ</div>
              <div className="text-base font-semibold text-zinc-800">Call Family &amp; Trusted Contacts</div>
              <p className="text-xs text-zinc-500">
                Direct phone links to Rahul Nair (Dubai), Radha Teacher (50m), and 108 / Police
              </p>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: FINANCIAL SHIELD */}
      {tab === 'shield' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Financial Shield — AI Scam Detector</CardTitle>
              <CardDescription>
                Paste an SMS/WhatsApp message or upload a screenshot to detect KSEB, bank, UPI, OTP, or phishing scams.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-[44px] w-full sm:w-auto"
                  onClick={() =>
                    setScamText(
                      'URGENT KSEB: Your electricity will be disconnected tonight at 9:30 PM due to unpaid bill ₹840. Pay immediately via http://kseb-quickpay.in or call +91-9831044912.'
                    )
                  }
                >
                  Load Sample KSEB Scam SMS
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-[44px] w-full sm:w-auto"
                  onClick={() =>
                    setScamText(
                      'SBI Alert: Your pension KYC has expired. Share your 6-digit OTP immediately or transfer ₹10 to verify@upi to avoid account block.'
                    )
                  }
                >
                  Load Sample Bank/OTP Scam
                </Button>
              </div>

              <form onSubmit={handleAnalyzeScam} className="space-y-3">
                <Textarea
                  value={scamText}
                  onChange={(e) => setScamText(e.target.value)}
                  placeholder="Paste suspicious SMS, WhatsApp text, or call message here..."
                />

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <label className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 cursor-pointer">
                    <Upload className="h-4 w-4 shrink-0" />
                    <span className="truncate">{scamImage ? `Image: ${scamImage.name}` : 'Upload Screenshot Image'}</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>

                  <Button
                    type="submit"
                    className="min-h-[44px] w-full sm:w-auto"
                    disabled={scamLoading || (!scamText.trim() && !scamImage)}
                  >
                    {scamLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      'Analyze Message'
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {latestFraud && (
            <Card
              className={
                latestFraud.risk_level === 'High Risk'
                  ? 'border-2 border-red-600'
                  : latestFraud.risk_level === 'Suspicious'
                  ? 'border-2 border-amber-500'
                  : 'border-2 border-emerald-600'
              }
            >
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge
                      variant={
                        latestFraud.risk_level === 'High Risk'
                          ? 'danger'
                          : latestFraud.risk_level === 'Suspicious'
                          ? 'warning'
                          : 'safe'
                      }
                    >
                      {latestFraud.risk_level} • Risk Score: {latestFraud.risk_score}/100
                    </Badge>
                    <CardTitle className="mt-2 text-lg">{latestFraud.category}</CardTitle>
                  </div>
                  <Badge variant="muted">{latestFraud.ai_provider}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-lg font-bold text-[#0A0A0A] font-malayalam">
                      {latestFraud.malayalam_explanation}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label="Play Malayalam explanation"
                      className="min-h-[44px] min-w-[44px]"
                      onClick={() =>
                        speakAssistantResponse(
                          latestFraud.malayalam_explanation,
                          latestFraud.explanation
                        )
                      }
                    >
                      <Volume2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-sm text-zinc-700">{latestFraud.explanation}</p>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                    Suspicious Indicators
                  </h4>
                  <ul className="space-y-1 text-sm text-zinc-800">
                    {latestFraud.indicators.map((ind, idx) => (
                      <li key={idx}>• {ind}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-zinc-200 p-3 text-sm">
                  <strong>Recommended Action:</strong> {latestFraud.recommended_action}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Button
                    type="button"
                    variant={latestFraud.notified_family ? 'outline' : 'default'}
                    disabled={notifyBusy || latestFraud.notified_family}
                    onClick={handleNotifyFamilyFraud}
                  >
                    {notifyBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                    {latestFraud.notified_family ? 'Family Notified ✓' : 'Notify Family'}
                  </Button>
                  <span className="text-xs text-zinc-500">Saved to persistent database</span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: MALAYALAM AI COMPANION */}
      {tab === 'companion' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-xl">Malayalam AI Companion (തുണ)</CardTitle>
                <CardDescription>
                  Supports Malayalam, English, and Manglish. Emergency phrases offer an explicit SOS confirmation button.
                </CardDescription>
              </div>
              <Badge variant="muted">Server-Protected AI + Fallback</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {chatHistory.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl p-4 ${
                    item.role === 'user'
                      ? 'ml-8 bg-[#0A0A0A] text-white'
                      : 'mr-4 border border-zinc-200 bg-zinc-50 text-[#0A0A0A]'
                  }`}
                >
                  <p className="text-lg font-semibold font-malayalam leading-snug">{item.text}</p>
                  {item.reply?.replyEn && (
                    <p className="text-xs text-zinc-600 mt-1">{item.reply.replyEn}</p>
                  )}
                  {item.reply?.provider && (
                    <p className="text-[11px] text-zinc-400 mt-1">Source: {item.reply.provider}</p>
                  )}

                  {/* Explicit controlled actions — never silent auto-SOS */}
                  {item.reply?.suggestSos && (
                    <div className="mt-3 pt-3 border-t border-zinc-200 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          handleTriggerSos('sos', 'Explicitly confirmed SOS from AI Companion suggestion')
                        }
                      >
                        <AlertOctagon className="h-4 w-4" />
                        Confirm &amp; Send SOS
                      </Button>
                      <span className="text-xs text-zinc-600">Requires your explicit tap</span>
                    </div>
                  )}

                  {item.reply?.suggestScamCheck && (
                    <div className="mt-3">
                      <Button size="sm" variant="outline" onClick={() => setTab('shield')}>
                        Open Financial Shield
                      </Button>
                    </div>
                  )}

                  {item.reply?.suggestMedication && (
                    <div className="mt-3">
                      <Button size="sm" variant="outline" onClick={() => setTab('medications')}>
                        Open Medication Reminders
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {speechNotice && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">{speechNotice}</p>}

            <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1">
              {[
                'എനിക്ക് സുഖമാണ് (I am well)',
                'KSEB bill message fake aano?',
                'Enikku BP gulika eppozha?',
                'Enikku thala chuttunnu, help venam',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => handleSendChat(sample)}
                  className="shrink-0 min-h-[38px] rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-black cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendChat();
              }}
              className="flex gap-2"
            >
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type Malayalam, English, or Manglish..."
                className="min-h-[44px]"
              />
              <Button
                type="button"
                variant={listening ? 'danger' : 'outline'}
                className="min-h-[44px] min-w-[44px] shrink-0"
                onClick={handleVoiceMic}
                aria-label="Speak"
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </Button>
              <Button
                type="submit"
                className="min-h-[44px] min-w-[44px] shrink-0"
                disabled={chatBusy || !chatInput.trim()}
                aria-label="Send"
              >
                {chatBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 4: FALL SAFETY (PREVENTION + DEMO SENSOR) */}
      {tab === 'fall' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button
              variant={fallTab === 'sensor' ? 'default' : 'outline'}
              className="min-h-[44px]"
              onClick={() => setFallTab('sensor')}
            >
              Simulated Fall Sensor (Demo)
            </Button>
            <Button
              variant={fallTab === 'prevention' ? 'default' : 'outline'}
              className="min-h-[44px]"
              onClick={() => setFallTab('prevention')}
            >
              Fall Prevention &amp; Home Safety
            </Button>
          </div>

          {fallTab === 'sensor' && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-xl">Demo Fall Sensor Simulation</CardTitle>
                    <CardDescription>
                      Web browsers do not have wearable fall hardware. Use this controllable demo sensor to test unanswered escalation.
                    </CardDescription>
                  </div>
                  <Badge variant="muted">DEMO SENSOR</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-medium text-zinc-700">
                    Escalation countdown (seconds):
                  </label>
                  <select
                    value={fallDelaySec}
                    onChange={(e) => setFallDelaySec(Number(e.target.value))}
                    className="rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value={5}>5 seconds (Fast Demo)</option>
                    <option value={10}>10 seconds (Recommended)</option>
                    <option value={15}>15 seconds</option>
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                  <Button
                    size="lg"
                    variant="danger"
                    className="w-full sm:w-auto min-h-[48px] h-auto py-2.5 whitespace-normal text-center"
                    disabled={fallCountdown !== null}
                    onClick={() => setFallCountdown(fallDelaySec)}
                  >
                    <Activity className="h-5 w-5 shrink-0" />
                    <span>DEMO SENSOR: Trigger Simulated Fall Event</span>
                  </Button>

                  <Button
                    size="lg"
                    variant={phoneMotionArmed ? 'default' : 'outline'}
                    className="w-full sm:w-auto min-h-[48px] h-auto py-2.5 whitespace-normal text-center"
                    onClick={handleArmPhoneAccelerometer}
                  >
                    {phoneMotionArmed
                      ? `Phone Drop Sensor Armed (${liveGForce} G)`
                      : 'Arm Phone Accelerometer (DeviceMotion)'}
                  </Button>

                  <Button
                    size="lg"
                    variant={tapAnywhereArmed ? 'danger' : 'outline'}
                    className="w-full sm:w-auto min-h-[48px] h-auto py-2.5 whitespace-normal text-center"
                    onClick={() => setTapAnywhereArmed((v) => !v)}
                  >
                    {tapAnywhereArmed ? 'Disarm Quick-Tap Mode' : 'Arm Quick-Tap Fall Trigger'}
                  </Button>
                </div>

                {tapAnywhereArmed && (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setTapAnywhereArmed(false);
                      handleTriggerSos(
                        'fall_unanswered',
                        'Quick-tap Fall Alert triggered — Caretakers & Family notified immediately',
                        true
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        setTapAnywhereArmed(false);
                        handleTriggerSos(
                          'fall_unanswered',
                          'Quick-tap Fall Alert triggered — Caretakers & Family notified immediately',
                          true
                        );
                      }
                    }}
                    className="mt-4 rounded-2xl border-2 border-dashed border-red-600 bg-red-50 p-10 text-center cursor-pointer hover:bg-red-100 transition"
                  >
                    <p className="text-xl font-extrabold text-red-900">
                      FALL / PANIC SENSOR ARMED — CLICK ANYWHERE HERE
                    </p>
                    <p className="text-sm text-red-800 mt-1">
                      Tapping anywhere on this surface immediately sends a Fall Alert to Caretakers &amp; Family.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {fallTab === 'prevention' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Fall-Risk &amp; Home Safety Assessment</CardTitle>
                <CardDescription>
                  Check any risk factors or room hazards to generate persisted recommendations for Amma and Rahul.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2.5">
                    <h4 className="text-sm font-bold text-[#0A0A0A]">Personal Fall-Risk Questionnaire</h4>
                    {[
                      { label: 'Previous falls in past 12 months', val: prevFalls, set: setPrevFalls },
                      { label: 'Balance problems when standing', val: balanceProb, set: setBalanceProb },
                      { label: 'Walking difficulties', val: walkDiff, set: setWalkDiff },
                      { label: 'Dizziness / lightheadedness', val: dizziness, set: setDizziness },
                      { label: 'Vision problems', val: visionProb, set: setVisionProb },
                    ].map((item) => (
                      <label key={item.label} className="flex items-center gap-2.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.val}
                          onChange={(e) => item.set(e.target.checked)}
                          className="h-4 w-4 rounded border-zinc-400"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-sm font-bold text-[#0A0A0A]">Home Safety Checklist (Check if Safe)</h4>
                    {[
                      { label: 'Bathroom has non-slip mat & grab bars', val: bathSafe, set: setBathSafe },
                      { label: 'Bedroom path is clear & lit at night', val: bedSafe, set: setBedSafe },
                      { label: 'Staircase has sturdy handrails', val: stairSafe, set: setStairSafe },
                      { label: 'Kitchen floor dry & items reachable', val: kitchenSafe, set: setKitchenSafe },
                    ].map((item) => (
                      <label key={item.label} className="flex items-center gap-2.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.val}
                          onChange={(e) => item.set(e.target.checked)}
                          className="h-4 w-4 rounded border-zinc-400"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <Button onClick={handleSaveAssessments} disabled={savingAssessment}>
                  {savingAssessment ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save Assessments &amp; Update Recommendations
                </Button>

                {snapshot.fallAssessments[0] && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">Latest Fall-Risk Result</span>
                      <Badge
                        variant={
                          snapshot.fallAssessments[0].risk_level === 'High'
                            ? 'danger'
                            : snapshot.fallAssessments[0].risk_level === 'Moderate'
                            ? 'warning'
                            : 'safe'
                        }
                      >
                        {snapshot.fallAssessments[0].risk_level} ({snapshot.fallAssessments[0].risk_score}/100)
                      </Badge>
                    </div>
                    <ul className="text-xs text-zinc-700 space-y-1">
                      {snapshot.fallAssessments[0].recommendations.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* TAB 5: MEDICATION REMINDERS & SMART PILL DISPENSER */}
      {tab === 'medications' && (
        <div className="space-y-6">
          {/* Smart Pill Dispenser Integration Card */}
          <Card className="border-zinc-300">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0A0A0A] text-white shrink-0">
                    <Box className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Smart Pill Dispenser (THUNA-BOX-01)</CardTitle>
                    <CardDescription>
                      Auto-notifies Rahul in Dubai whenever a medicine compartment is opened &amp; taken
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="safe">Connected • 94% Battery</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <label className="text-xs font-semibold text-zinc-700 shrink-0">
                  Dispenser Slot:
                </label>
                <select
                  value={selectedDispenserMedId || snapshot.medicationSchedules[0]?.id || ''}
                  onChange={(e) => setSelectedDispenserMedId(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-[#0A0A0A]"
                >
                  {snapshot.medicationSchedules.map((med, i) => (
                    <option key={med.id} value={med.id}>
                      Slot {i + 1} ({med.reminder_time}) — {med.name} ({med.dosage})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Button
                  size="lg"
                  variant="safe"
                  className="min-h-[48px] w-full sm:w-auto"
                  disabled={dispenserBusy || snapshot.medicationSchedules.length === 0}
                  onClick={() => handleSmartDispenserTrigger('dispensed_and_taken')}
                >
                  {dispenserBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Simulate Dispenser: Medicine Taken → Notify Family
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="min-h-[48px] w-full sm:w-auto"
                  disabled={dispenserBusy || snapshot.medicationSchedules.length === 0}
                  onClick={() => handleSmartDispenserTrigger('missed_dose')}
                >
                  Simulate Missed Dose Alert
                </Button>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowWebhookInfo((v) => !v)}
                  className="text-xs font-semibold text-zinc-600 underline hover:text-black cursor-pointer"
                >
                  {showWebhookInfo ? 'Hide IoT Hardware Webhook Details' : 'Show IoT Hardware Webhook (ESP32 / Pi)'}
                </button>
                {showWebhookInfo && (
                  <pre className="mt-2 overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-[11px] text-zinc-800">
{`POST /api/pill-dispenser/event
{ "deviceId": "THUNA-BOX-01", "slotLabel": "Slot 1", "eventType": "dispensed_and_taken" }`}
                  </pre>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Medication Reminders</CardTitle>
              <CardDescription>
                Manage schedules, log doses, and test simulated browser reminder notifications.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <form onSubmit={handleAddMedication} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <Input
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Medication name"
                  className="min-h-[44px]"
                />
                <Input
                  value={medDosage}
                  onChange={(e) => setMedDosage(e.target.value)}
                  placeholder="Dosage instructions"
                  className="min-h-[44px]"
                />
                <Input type="time" value={medTime} onChange={(e) => setMedTime(e.target.value)} className="min-h-[44px]" />
                <Button type="submit" className="min-h-[44px]" disabled={medBusy || !medName.trim() || !medDosage.trim()}>
                  Add Medication
                </Button>
              </form>

              <div className="space-y-3">
                {snapshot.medicationSchedules.map((med) => (
                  <div
                    key={med.id}
                    className="rounded-xl border border-zinc-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-[#0A0A0A]">{med.name}</span>
                        <Badge variant="muted">
                          <Clock className="h-3 w-3" />
                          {med.reminder_time}
                        </Badge>
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5">{med.dosage}</p>
                    </div>

                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
                      <Button
                        size="sm"
                        variant="safe"
                        className="min-h-[44px]"
                        disabled={medBusy}
                        onClick={() => handleMedAction(med.id, 'taken')}
                      >
                        Taken
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-[44px]"
                        disabled={medBusy}
                        onClick={() => handleMedAction(med.id, 'snoozed')}
                      >
                        Snooze
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-[44px]"
                        disabled={medBusy}
                        onClick={() => handleMedAction(med.id, 'skipped')}
                      >
                        Skipped
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="min-h-[44px]"
                        onClick={async () => {
                          const res = await triggerBrowserMedicationNotification(med.name, med.dosage);
                          onNotify(
                            res === 'granted'
                              ? `Simulated browser notification shown for ${med.name}.`
                              : `Simulated notification fallback: Reminder for ${med.name} (${med.dosage}).`
                          );
                        }}
                      >
                        Test Alert
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Reminder History */}
              <div className="border-t border-zinc-200 pt-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                  Persisted Reminder History
                </h4>
                {snapshot.medicationLogs.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between text-xs rounded-lg bg-zinc-50 border border-zinc-200 px-3 py-2"
                  >
                    <span>
                      <strong>{log.medication_name || 'Medication'}</strong> — {log.status.toUpperCase()}
                    </span>
                    <span className="text-zinc-500">{formatDateTime(log.logged_at)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 6: CALL FAMILY */}
      {tab === 'call' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Call Family &amp; Trusted Responders</CardTitle>
            <CardDescription>
              Tap a phone number to call from your device, or send a quick check-in pulse.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {snapshot.contacts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-zinc-200 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-base font-bold text-[#0A0A0A]">{c.name}</p>
                  <p className="text-xs text-zinc-600">{c.relation}</p>
                </div>
                <a
                  href={`tel:${c.phone.replace(/\s+/g, '')}`}
                  className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800"
                >
                  <PhoneCall className="h-4 w-4" />
                  {c.phone}
                </a>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* TAB 7: GOVERNMENT SCHEMES & PROGRAM REMINDERS */}
      {tab === 'schemes' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-xl font-malayalam">
                    സർക്കാർ പദ്ധതികളും ഓർമ്മപ്പെടുത്തലുകളും • Govt Schemes &amp; Programs
                  </CardTitle>
                  <CardDescription>
                    Matched for {snapshot.seniorProfile.full_name} ({snapshot.seniorProfile.location_label}) • Active reminders: {schemeReminders.length}
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-[44px] w-full sm:w-auto shrink-0"
                  onClick={() => {
                    const activeCount = schemeReminders.length;
                    void speakAssistantResponse(
                      `അമ്മേ, നിങ്ങൾക്ക് അർഹതയുള്ള ${ELIGIBLE_SCHEMES.length} സർക്കാർ പദ്ധതികളിൽ ${activeCount} എണ്ണത്തിന് ഓർമ്മപ്പെടുത്തൽ സജീവമാണ്. വയോജന പെൻഷൻ മസ്റ്ററിംഗും വയോമിത്രം ക്ലിനിക്കും പരിശോധിക്കാം.`,
                      `Amma, ${activeCount} of ${ELIGIBLE_SCHEMES.length} eligible scheme reminders are active, including Pension Mustering and Vayomithram clinic alerts.`
                    );
                  }}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>Hear Reminders in Malayalam</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {ELIGIBLE_SCHEMES.map((scheme) => {
                const isReminded = schemeReminders.includes(scheme.id);
                return (
                  <div
                    key={scheme.id}
                    className="rounded-2xl border border-zinc-200 p-4 sm:p-5 space-y-3 bg-white"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base sm:text-lg font-extrabold text-[#0A0A0A] font-malayalam">
                            {scheme.titleMl}
                          </span>
                          <Badge
                            variant={
                              scheme.urgency === 'due_soon'
                                ? 'warning'
                                : scheme.urgency === 'monthly'
                                ? 'default'
                                : 'safe'
                            }
                          >
                            {scheme.urgency === 'due_soon'
                              ? 'Action / Renewal Reminder'
                              : scheme.urgency === 'monthly'
                              ? 'Monthly Program'
                              : 'Eligible Benefit'}
                          </Badge>
                        </div>
                        <p className="text-sm font-bold text-zinc-800">{scheme.titleEn}</p>
                        <p className="text-xs text-zinc-500">{scheme.authority}</p>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="min-h-[44px] shrink-0"
                        onClick={() =>
                          speakAssistantResponse(
                            scheme.voiceMl,
                            `${scheme.titleEn}. ${scheme.deadlineLabel}`
                          )
                        }
                      >
                        <Volume2 className="h-4 w-4" />
                        <span>Listen</span>
                      </Button>
                    </div>

                    <p className="text-xs sm:text-sm text-zinc-700">{scheme.benefit}</p>

                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs space-y-1">
                      <p className="font-semibold text-[#0A0A0A] flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        <span>{scheme.eligibilityReason}</span>
                      </p>
                      <p className="text-zinc-700 flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        <span>{scheme.deadlineLabel}</span>
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={isReminded ? 'safe' : 'default'}
                        className="min-h-[44px] w-full sm:w-auto"
                        onClick={() => toggleSchemeReminder(scheme)}
                      >
                        <Bell className="h-4 w-4" />
                        <span>{isReminded ? 'Reminder On ✓' : 'Set Reminder'}</span>
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="min-h-[44px] w-full sm:w-auto"
                        disabled={socialBusy}
                        onClick={() => handleShareSchemeWithFamily(scheme)}
                      >
                        {socialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        <span>Ask {snapshot.familyProfile.full_name} to Help</span>
                      </Button>

                      {scheme.helpline && (
                        <a
                          href={`tel:${scheme.helpline}`}
                          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 transition-colors"
                        >
                          <PhoneCall className="h-4 w-4 shrink-0" />
                          <span>Call Helpline {scheme.helpline}</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 8: SOCIAL CONNECTION & COMMUNITY CIRCLE */}
      {tab === 'social' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-xl font-malayalam">
                സാമൂഹിക കൂട്ടായ്മയും ബന്ധങ്ങളും • Social Connection
              </CardTitle>
              <CardDescription>
                Stay emotionally connected with Rahul (Dubai), neighbours in Kottayam, and local senior circles.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-zinc-200 p-4 space-y-3 bg-white">
                  <div className="space-y-1">
                    <p className="text-base font-extrabold text-[#0A0A0A] font-malayalam">
                      {snapshot.familyProfile.full_name} • മകൻ (Dubai)
                    </p>
                    <p className="text-xs text-zinc-600">
                      Send a cheerful check-in, talk on phone, or drop a WhatsApp hello.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href={`tel:${(snapshot.familyProfile.phone || '+971504829104').replace(/\s+/g, '')}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] px-3 py-2 text-xs font-bold text-white hover:bg-zinc-800"
                    >
                      <PhoneCall className="h-4 w-4 shrink-0" />
                      <span>Call Rahul</span>
                    </a>
                    <a
                      href={`https://wa.me/${(snapshot.familyProfile.phone || '+971504829104').replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                        'മോനേ രാഹുൽ, സുഖമാണോ? സംസാരിക്കാൻ സമയം ഉണ്ടോ? (Amma sent a warm greeting via THUNA AI)'
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-[#0A0A0A] hover:border-black"
                    >
                      <MessageSquare className="h-4 w-4 shrink-0" />
                      <span>WhatsApp Hello</span>
                    </a>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-[44px] w-full"
                    disabled={socialBusy}
                    onClick={() =>
                      handleSendSocialGreeting(
                        snapshot.familyProfile.full_name,
                        'Amma tapped "Let us talk today!" from Social Connection'
                      )
                    }
                  >
                    {socialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>Send &ldquo;Missing You • Let&apos;s Talk&rdquo; Ping</span>
                  </Button>
                </div>

                <div className="rounded-2xl border border-zinc-200 p-4 space-y-3 bg-white">
                  <div className="space-y-1">
                    <p className="text-base font-extrabold text-[#0A0A0A] font-malayalam">
                      രാധ ടീച്ചർ &amp; ബിന്ദു • Neighbours (50m–400m)
                    </p>
                    <p className="text-xs text-zinc-600">
                      Invite Radha Teacher over for evening tea or connect with your Kudumbashree companion.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href="tel:+919847051209"
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] px-3 py-2 text-xs font-bold text-white hover:bg-zinc-800"
                    >
                      <PhoneCall className="h-4 w-4 shrink-0" />
                      <span>Call Radha Teacher</span>
                    </a>
                    <a
                      href={`tel:${(snapshot.responderProfile.phone || '+919447188320').replace(/\s+/g, '')}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-bold text-[#0A0A0A] hover:border-black"
                    >
                      <PhoneCall className="h-4 w-4 shrink-0" />
                      <span>Call Bindu (Unit #14)</span>
                    </a>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-[44px] w-full"
                    disabled={socialBusy}
                    onClick={() =>
                      handleSendSocialGreeting(
                        'Radha Teacher & Family',
                        'Amma invited Radha Teacher for evening tea at Baker Junction'
                      )
                    }
                  >
                    {socialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                    <span>Invite Neighbour for Evening Tea</span>
                  </Button>
                </div>
              </div>

              {/* Local Senior Meetups & Community Circles */}
              <div className="border-t border-zinc-200 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-extrabold text-[#0A0A0A]">
                    Nearby Kottayam Senior Meetups &amp; Circles
                  </h4>
                  <Badge variant="outline">{joinedSocialEvents.length} Joined</Badge>
                </div>

                {SOCIAL_EVENTS.map((ev) => {
                  const isJoined = joinedSocialEvents.includes(ev.id);
                  return (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-zinc-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-base font-bold text-[#0A0A0A] font-malayalam">
                          {ev.titleMl}
                        </p>
                        <p className="text-sm font-semibold text-zinc-800">{ev.titleEn}</p>
                        <p className="text-xs text-zinc-600">{ev.organizer}</p>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {ev.schedule}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {ev.place}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="min-h-[44px]"
                          onClick={() =>
                            speakAssistantResponse(
                              `${ev.titleMl}. സമയം: ${ev.schedule}. സ്ഥലം: ${ev.place}`,
                              `${ev.titleEn} on ${ev.schedule} at ${ev.place}`
                            )
                          }
                        >
                          <Volume2 className="h-4 w-4" />
                          <span>Listen</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={isJoined ? 'safe' : 'default'}
                          className="min-h-[44px]"
                          onClick={() => toggleJoinSocialEvent(ev)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{isJoined ? 'Joined ✓' : 'Join Circle'}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* THUMB-REACHABLE FLOATING ASSIST DOCK */}
      {!assistOpen && (
        <div className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-md z-30">
          <button
            type="button"
            onClick={() => {
              playChime('chime');
              setAssistOpen(true);
            }}
            className="flex w-full min-h-[52px] items-center justify-between rounded-full border border-zinc-800 bg-[#0A0A0A] px-5 py-2.5 text-white shadow-xl active:scale-[0.99] transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span className="text-sm font-bold font-malayalam">തുണ • Ask THUNA Voice</span>
            </div>
            <Mic className="h-4 w-4 shrink-0" />
          </button>
        </div>
      )}

      {/* GEMINI-STYLE DEFAULT DIGITAL ASSISTANT BOTTOM OVERLAY */}
      {assistOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px] p-3 sm:p-6"
          onClick={() => setAssistOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-enter w-full max-w-xl rounded-[28px] border border-zinc-200 bg-white text-[#0A0A0A] shadow-[0_24px_70px_rgba(0,0,0,0.3)] overflow-hidden flex flex-col"
          >
            {/* Top Handle & Gemini-style Sparkle Bar */}
            <div className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-zinc-100 space-y-2.5">
              <div className="mx-auto h-1 w-10 rounded-full bg-zinc-300" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-white ${
                      listening ? 'animate-pulse ring-4 ring-black/15' : ''
                    }`}
                  >
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0A0A0A] font-malayalam leading-tight">
                      {listening ? 'കേൾക്കുന്നു... (Listening)' : 'THUNA • തുണ'}
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      Screen &amp; Scam Voice Assistant
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAssistOpen(false)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                  aria-label="Close Digital Assistant"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleSafeCheckin();
                    speakAssistantResponse(
                      'രാഹുലിന് സുരക്ഷിത സന്ദേശം അയച്ചിട്ടുണ്ട്.',
                      'Safe check-in sent to Rahul.'
                    );
                  }}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Safe Check-In
                </button>
                <button
                  type="button"
                  disabled={sosBusy || Boolean(activeIncident)}
                  onClick={() => {
                    setAssistOpen(false);
                    handleTriggerSos('sos', 'Triggered SOS from Power-Button Assistant Overlay');
                  }}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
                  Send SOS
                </button>
              </div>
            </div>

            {/* Minimal Conversational Stream */}
            <div className="px-4 sm:px-5 py-3.5 space-y-2.5 max-h-[42vh] overflow-y-auto">
              {chatHistory.slice(-3).map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl px-4 py-3 ${
                    item.role === 'user'
                      ? 'ml-8 bg-[#0A0A0A] text-white'
                      : 'mr-2 bg-zinc-100 text-[#0A0A0A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-base sm:text-lg font-bold font-malayalam leading-snug">
                        {item.text}
                      </p>
                      {item.reply?.replyEn && (
                        <p className="text-xs text-zinc-600 mt-1">{item.reply.replyEn}</p>
                      )}
                      {item.reply?.provider && (
                        <p className="text-[10px] text-zinc-400 mt-1">{item.reply.provider}</p>
                      )}
                    </div>
                    {item.role === 'assistant' && item.reply && (
                      <button
                        type="button"
                        onClick={() =>
                          speakAssistantResponse(item.reply!.replyMl, item.reply!.replyEn)
                        }
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-200 cursor-pointer"
                        aria-label="Replay voice"
                        title="Replay voice"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {item.reply?.suggestSos && (
                    <div className="mt-2.5 pt-2 border-t border-zinc-200">
                      <Button
                        size="sm"
                        variant="danger"
                        className="min-h-[44px]"
                        onClick={() => {
                          setAssistOpen(false);
                          handleTriggerSos('sos', 'Confirmed SOS from Assistant Suggestion');
                        }}
                      >
                        <AlertOctagon className="h-3.5 w-3.5" />
                        Confirm &amp; Send SOS
                      </Button>
                    </div>
                  )}
                </div>
              ))}

              {chatBusy && (
                <div className="inline-flex items-center gap-2 rounded-2xl bg-zinc-100 px-4 py-2.5 text-xs font-medium text-zinc-600">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Thinking...
                </div>
              )}
            </div>

            {/* Bottom Gemini Pill Input & Mic Bar */}
            <div className="px-4 pb-4 pt-2 space-y-2.5 bg-white">
              <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5">
                {[
                  'എനിക്ക് സുഖമാണ് (I am fine)',
                  'രാവിലത്തെ മരുന്ന് കഴിച്ചു (Took medicine)',
                  'എനിക്ക് സഹായം വേണം (Need help)',
                  'KSEB message fake aano?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSendChat(q)}
                    className="shrink-0 min-h-[36px] rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:border-black transition cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat();
                }}
                className="flex items-center gap-2 rounded-full border border-zinc-300 bg-zinc-50 pl-4 pr-1.5 py-1.5 focus-within:border-black focus-within:bg-white transition"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask THUNA..."
                  className="min-w-0 flex-1 bg-transparent text-sm text-[#0A0A0A] placeholder:text-zinc-500 focus:outline-none"
                />
                {chatInput.trim() && (
                  <button
                    type="submit"
                    disabled={chatBusy}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-200 text-[#0A0A0A] hover:bg-zinc-300 cursor-pointer"
                    aria-label="Send message"
                  >
                    {chatBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleVoiceMic}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition cursor-pointer ${
                    listening
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'bg-[#0A0A0A] text-white hover:bg-zinc-800'
                  }`}
                  aria-label="Tap to speak"
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* Urgent Problem / SOS / Scam / Ambient / Missed Pill Pop-Up Modal */}
      {urgentPopup && fallCountdown === null && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="animate-enter w-full max-w-md rounded-2xl border-2 border-red-600 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <Badge variant="danger">{urgentPopup.badge}</Badge>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0A0A0A] font-malayalam leading-snug">
                  {urgentPopup.titleMl}
                </h2>
                <p className="text-sm font-bold text-red-700">{urgentPopup.titleEn}</p>
              </div>
              <button
                type="button"
                onClick={() => setUrgentPopup(null)}
                aria-label="Close alert popup"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-zinc-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-1.5 text-xs sm:text-sm text-zinc-800">
              <p>{urgentPopup.body}</p>
              {urgentPopup.detail && (
                <p className="text-xs text-zinc-600 font-medium">{urgentPopup.detail}</p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <a
                href={`tel:${snapshot.familyProfile.phone}`}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A0A0A] px-4 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 transition-colors"
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span>Call {snapshot.familyProfile.full_name}</span>
              </a>
              {urgentPopup.kind === 'sos' && activeIncident ? (
                <Button
                  variant="outline"
                  className="min-h-[48px] flex-1"
                  disabled={sosBusy}
                  onClick={() => {
                    setUrgentPopup(null);
                    handleCancelSos();
                  }}
                >
                  Cancel False Alarm
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="min-h-[48px] flex-1"
                  onClick={() => setUrgentPopup(null)}
                >
                  I Understand
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Centered Fall Detection Pop-Up Modal */}
      {fallCountdown !== null && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="animate-enter w-full max-w-md rounded-2xl border-2 border-amber-500 bg-white p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <Badge variant="warning">POTENTIAL FALL DETECTED</Badge>
                <h2 className="text-2xl font-extrabold text-[#0A0A0A] font-malayalam leading-tight">
                  അമ്മേ, വീണോ? Are you okay?
                </h2>
                <p className="text-sm text-zinc-700">
                  Escalating to Emergency SOS in <strong>{fallCountdown} seconds</strong> unless you confirm you are okay.
                </p>
              </div>
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-500 bg-amber-50 text-2xl font-black text-amber-900 tabular-nums">
                {fallCountdown}s
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <Button
                size="lg"
                variant="safe"
                className="min-h-[52px] w-full text-base font-extrabold"
                onClick={() => {
                  setFallCountdown(null);
                  onNotify('Confirmed safe — fall alert cancelled.');
                }}
              >
                <CheckCircle2 className="h-5 w-5" />
                I Am Okay (Cancel Alert)
              </Button>
              <Button
                size="lg"
                variant="danger"
                className="min-h-[52px] w-full text-base font-extrabold"
                onClick={() => {
                  setFallCountdown(null);
                  handleTriggerSos('fall_unanswered', 'Senior requested immediate SOS after simulated fall', true);
                }}
              >
                <AlertOctagon className="h-5 w-5" />
                Send SOS Now
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
