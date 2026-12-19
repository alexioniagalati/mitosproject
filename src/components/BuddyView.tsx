import { useState, useRef, useEffect } from 'react';
import {
  Camera,
  SwitchCamera,
  VideoOff,
  RefreshCw,
  Pipette,
  Monitor,
  MonitorOff,
  Volume2,
  Send,
  Loader2,
  Mic,
  Square,
  Flag,
  Copy,
  Download,
  Check,
  Upload,
  X,
  MessageCircle,
  Palette,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  BuddyMessage,
  BuddyMode,
  FrictionReport,
  InspectedColor,
} from '../types/accessibility';
import { buildInspectedColor } from '../utils/colorTools';
import {
  blobToBase64,
  captureVideoFrameToMedia,
  fileToEncodedMedia,
  urlToEncodedImage,
  type EncodedMedia,
} from '../utils/mediaHelpers';
import {
  buddyAnalyzeApi,
  createFrictionReportApi,
  transcribeAudioApi,
} from '../utils/apiClient';
import {
  notifyBuddyHelpful,
  notifyFrictionReported,
} from '../utils/hfaClient';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';
import { CustomizableBuddyAvatar } from './CustomizableBuddyAvatar';
import { CustomizeBuddySection } from './CustomizeBuddySection';

const DEMO_PORTAL_IMAGE = '/src/assets/images/demo_portal_screen_1795857334585.jpg';
const FRICTION_STORAGE_KEY = 'vima_friction_reports_v1';

interface LiveCaptionRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface LiveCaptionRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onresult: ((ev: LiveCaptionRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type LiveCaptionRecognitionCtor = new () => LiveCaptionRecognition;

function getLiveSpeechRecognitionCtor(): LiveCaptionRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: LiveCaptionRecognitionCtor;
    webkitSpeechRecognition?: LiveCaptionRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface BuddyViewProps {
  profile: AccessibilityProfile;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onBackHome: () => void;
}

export function BuddyView({ profile, onUpdateProfile }: BuddyViewProps) {
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [savedBuddyNotice, setSavedBuddyNotice] = useState(false);
  const [mode, setMode] = useState<BuddyMode>('general');
  const [openTool, setOpenTool] = useState<'none' | 'screen' | 'captions' | 'friction' | 'history'>('none');
  const [screenMedia, setScreenMedia] = useState<EncodedMedia | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [pickerActive, setPickerActive] = useState(true);
  const [inspectedColor, setInspectedColor] = useState<InspectedColor | null>(null);

  const [messages, setMessages] = useState<BuddyMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Χρειάζεσαι ένα χεράκι; Διάλεξε ένα εργαλείο παρακάτω ή ρώτησέ με ό,τι θέλεις!',
      timestamp: new Date().toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ratedAssistantIds, setRatedAssistantIds] = useState<Record<string, boolean>>({});

  // Live Captions state
  const [captionsActive, setCaptionsActive] = useState(false);
  const [captionLines, setCaptionLines] = useState<Array<{ time: string; text: string }>>([]);
  const [captionStatus, setCaptionStatus] = useState<string>('');
  const captionsActiveRef = useRef<boolean>(false);
  const captionRecognitionRef = useRef<LiveCaptionRecognition | null>(null);
  const captionRestartTimerRef = useRef<number | null>(null);
  const captionStreamRef = useRef<MediaStream | null>(null);
  const captionIntervalRef = useRef<number | null>(null);
  const activeCaptionRecorderRef = useRef<MediaRecorder | null>(null);

  // Friction Report state
  const [serviceName, setServiceName] = useState('Ηλεκτρονική Γραμματεία Πανεπιστημίου');
  const [pageUrl, setPageUrl] = useState('https://portal.univ.edu/registration');
  const [barrierDescription, setBarrierDescription] = useState('');
  const [generatingReport, setGeneratingReport] = useState(false);
  const [savedReports, setSavedReports] = useState<FrictionReport[]>(() => {
    try {
      const raw = window.localStorage.getItem(FRICTION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as FrictionReport[]) : [];
    } catch {
      return [];
    }
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const buddyReplyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(FRICTION_STORAGE_KEY, JSON.stringify(savedReports));
    } catch {
      // ignore
    }
  }, [savedReports]);

  useEffect(() => {
    if (!screenMedia?.previewUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = img.naturalWidth || 1280;
      canvas.height = img.naturalHeight || 720;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = screenMedia.previewUrl;
  }, [screenMedia, openTool]);

  useEffect(() => {
    if (!isCameraOpen || !cameraVideoRef.current || !cameraStreamRef.current) return;
    const video = cameraVideoRef.current;
    video.srcObject = cameraStreamRef.current;
    void video.play().catch(() => {
      // autoplay handled by playsInline + muted
    });
  }, [isCameraOpen, cameraFacing]);

  useEffect(() => {
    return () => {
      captionsActiveRef.current = false;
      if (captionRestartTimerRef.current) window.clearTimeout(captionRestartTimerRef.current);
      if (captionRecognitionRef.current) {
        try {
          captionRecognitionRef.current.onend = null;
          captionRecognitionRef.current.abort();
        } catch {
          // ignore
        }
        captionRecognitionRef.current = null;
      }
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      captionStreamRef.current?.getTracks().forEach((t) => t.stop());
      if (captionIntervalRef.current) window.clearInterval(captionIntervalRef.current);
    };
  }, []);

  const stopCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
    setCameraLoading(false);
  };

  const stopScreenShare = () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setIsScreenSharing(false);
  };

  const startCamera = async (requestedFacing: 'environment' | 'user' = cameraFacing) => {
    setError(null);
    stopScreenShare();
    stopCamera();
    setOpenTool('screen');

    if (!navigator.mediaDevices?.getUserMedia) {
      // Directly fall back to native phone camera input (capture="environment")
      cameraInputRef.current?.click();
      return;
    }

    setCameraLoading(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        // Fallback when device doesn't support facingMode constraint (e.g. desktop webcam)
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      cameraStreamRef.current = stream;
      setCameraFacing(requestedFacing);
      setIsCameraOpen(true);

      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setIsCameraOpen(false);
        };
      }
    } catch {
      setIsCameraOpen(false);
      setError(
        'Δεν ήταν δυνατή η άμεση πρόσβαση στην κάμερα από τον browser. Πάτησε «Κάμερα συσκευής» για να ανοίξεις την κάμερα του κινητού σου.'
      );
    } finally {
      setCameraLoading(false);
    }
  };

  const switchCamera = () => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    void startCamera(nextFacing);
  };

  const startScreenShare = async () => {
    setError(null);
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setError(
          'Η ζωντανή κοινή χρήση οθόνης δεν υποστηρίζεται εδώ. Ανέβασε στιγμιότυπο ή δοκίμασε το παράδειγμα πύλης.'
        );
        return;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } },
        audio: false,
      });
      screenStreamRef.current = stream;
      setIsScreenSharing(true);

      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => setIsScreenSharing(false);
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setError('Δεν δόθηκε άδεια κοινής χρήσης οθόνης. Μπορείς να ανεβάσεις στιγμιότυπο.');
      setIsScreenSharing(false);
    }
  };

  const captureFromLiveScreen = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const captured = captureVideoFrameToMedia(video, 'Στιγμιότυπο ζωντανής οθόνης', 'document');
    if (!captured) return;
    setScreenMedia(captured);
    setInspectedColor(null);
  };

  const handleLoadDemoPortal = async () => {
    setError(null);
    stopScreenShare();
    stopCamera();
    try {
      const encoded = await urlToEncodedImage(
        DEMO_PORTAL_IMAGE,
        'Ηλεκτρονική Γραμματεία — Δήλωση Μαθημάτων',
        'document'
      );
      setScreenMedia(encoded);
      setInspectedColor(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία φόρτωσης παραδείγματος.');
    }
  };

  const handleUploadScreenshot = async (file?: File, autoAnalyzePhoto = false) => {
    if (!file) return;
    setError(null);
    stopScreenShare();
    stopCamera();
    try {
      const encoded = await fileToEncodedMedia(file, autoAnalyzePhoto ? 'scene' : 'document');
      const mediaWithName: EncodedMedia = autoAnalyzePhoto
        ? { ...encoded, name: 'Φωτογραφία από κάμερα' }
        : encoded;
      setScreenMedia(mediaWithName);
      setInspectedColor(null);
      setOpenTool('screen');

      if (autoAnalyzePhoto) {
        const defaultPrompt =
          chatInput.trim() ||
          (mode === 'color_assist'
            ? 'Αναγνώρισε και εξήγησε λεκτικά τα χρώματα και τις λεπτομέρειες που φαίνονται στη φωτογραφία.'
            : 'Περίγραψε καθαρά τι φαίνεται στη φωτογραφία, διάβασε τυχόν κείμενα ή πινακίδες και πες μου τι μπορώ να κάνω αν χρειάζεται κάποιο βήμα.');
        if (chatInput.trim()) setChatInput('');
        buddyReplyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        void sendToBuddy(defaultPrompt, mode === 'color_assist' ? 'color_assist' : 'vision_nav', mediaWithName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αδυναμία φόρτωσης εικόνας.');
    }
  };

  const capturePhotoFromCamera = () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError('Η κάμερα ετοιμάζεται ακόμα. Δοκίμασε ξανά σε ένα δευτερόλεπτο.');
      return;
    }

    const preset = mode === 'color_assist' || mode === 'step_guide' ? 'document' : 'scene';
    const capturedMedia = captureVideoFrameToMedia(video, 'Φωτογραφία από κάμερα', preset);
    if (!capturedMedia) return;

    stopCamera();
    setScreenMedia(capturedMedia);
    setInspectedColor(null);

    const promptForPhoto =
      chatInput.trim() ||
      (mode === 'color_assist'
        ? 'Αναγνώρισε και εξήγησε λεκτικά τα χρώματα και τις λεπτομέρειες που φαίνονται στη φωτογραφία.'
        : 'Περίγραψε καθαρά τι φαίνεται στη φωτογραφία, διάβασε τυχόν κείμενα ή πινακίδες και πες μου αν υπάρχει κάποιο επόμενο βήμα.');
    if (chatInput.trim()) setChatInput('');

    buddyReplyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    void sendToBuddy(
      promptForPhoto,
      mode === 'color_assist' ? 'color_assist' : 'vision_nav',
      capturedMedia
    );
  };

  const sampleCanvasAtEvent = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!pickerActive || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor((e.clientX - rect.left) * scaleX)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor((e.clientY - rect.top) * scaleY)));

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const pixel = ctx.getImageData(x, y, 1, 1).data;
    const xPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((e.clientY - rect.top) / rect.height) * 100;
    setInspectedColor(buildInspectedColor(pixel[0], pixel[1], pixel[2], xPercent, yPercent));
  };

  const sendToBuddy = async (
    customPrompt?: string,
    overrideMode?: BuddyMode,
    overrideMedia?: EncodedMedia
  ) => {
    const activeMedia = overrideMedia ?? screenMedia;
    const promptText = (customPrompt ?? chatInput).trim();
    if (!promptText && !activeMedia) {
      setError('Γράψε μια ερώτηση ή τράβηξε πρώτα μια φωτογραφία με την κάμερα.');
      return;
    }

    const activeMode = overrideMode ?? mode;
    setError(null);
    setAnalyzing(true);

    const userMsg: BuddyMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: promptText || 'Ανάλυσε αυτή τη φωτογραφία.',
      timestamp: new Date().toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!customPrompt) setChatInput('');

    try {
      const res = await buddyAnalyzeApi({
        message: userMsg.text,
        history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        screenBase64: activeMedia?.base64,
        screenMimeType: activeMedia?.mimeType,
        mode: activeMode,
        inspectedColor: overrideMedia ? null : inspectedColor,
        appContext: activeMedia ? `Ενεργή εικόνα: ${activeMedia.name}` : 'Χωρίς ενεργή εικόνα',
        profile,
      });

      const assistantMsg: BuddyMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        nextSingleAction: res.nextSingleAction,
        screenElements: res.screenElements,
        colorGuidance: res.colorGuidance,
        timestamp: new Date().toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Σφάλμα επικοινωνίας με τον Buddy.');
    } finally {
      setAnalyzing(false);
    }
  };

  // Live Captions (Free browser Web Speech API primary, Gemini audio chunk fallback)
  const stopLiveCaptions = () => {
    captionsActiveRef.current = false;
    if (captionRestartTimerRef.current) {
      window.clearTimeout(captionRestartTimerRef.current);
      captionRestartTimerRef.current = null;
    }
    if (captionRecognitionRef.current) {
      try {
        captionRecognitionRef.current.onresult = null;
        captionRecognitionRef.current.onend = null;
        captionRecognitionRef.current.onerror = null;
        captionRecognitionRef.current.abort();
      } catch {
        // ignore
      }
      captionRecognitionRef.current = null;
    }
    if (captionIntervalRef.current) {
      window.clearInterval(captionIntervalRef.current);
      captionIntervalRef.current = null;
    }
    if (activeCaptionRecorderRef.current && activeCaptionRecorderRef.current.state !== 'inactive') {
      activeCaptionRecorderRef.current.stop();
    }
    captionStreamRef.current?.getTracks().forEach((t) => t.stop());
    captionStreamRef.current = null;
    setCaptionsActive(false);
    setCaptionStatus('');
  };

  const recordCaptionChunk = (stream: MediaStream) => {
    try {
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      activeCaptionRecorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 600) return;
        try {
          setCaptionStatus('Απομαγνητοφώνηση...');
          const b64 = await blobToBase64(blob);
          const { transcript } = await transcribeAudioApi(
            b64,
            (recorder.mimeType || 'audio/webm').split(';')[0]
          );
          if (transcript && transcript.length > 1) {
            setCaptionLines((prev) => [
              {
                time: new Date().toLocaleTimeString('el-GR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }),
                text: transcript,
              },
              ...prev.slice(0, 14),
            ]);
          }
        } catch {
          // Non-fatal chunk error
        } finally {
          if (captionsActiveRef.current) {
            setCaptionStatus('Ακρόαση ενεργή...');
          }
        }
      };
      recorder.start();
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 4200);
    } catch {
      stopLiveCaptions();
    }
  };

  const startLiveCaptionsFallback = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      captionStreamRef.current = stream;
      captionsActiveRef.current = true;
      setCaptionsActive(true);
      setCaptionStatus('Ακρόαση ενεργή...');
      recordCaptionChunk(stream);
      captionIntervalRef.current = window.setInterval(() => {
        if (captionStreamRef.current && captionsActiveRef.current) {
          recordCaptionChunk(captionStreamRef.current);
        }
      }, 4600);
    } catch {
      stopLiveCaptions();
      setError('Δεν δόθηκε άδεια μικροφώνου για τους ζωντανούς υπότιτλους.');
    }
  };

  const startBrowserLiveCaptions = (Ctor: LiveCaptionRecognitionCtor) => {
    try {
      const rec = new Ctor();
      rec.lang = 'el-GR';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onstart = () => {
        setCaptionStatus('Ακρόαση ενεργή...');
      };

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = (res[0]?.transcript || '').trim();
          if (!text) continue;
          if (res.isFinal) {
            setCaptionLines((prev) => [
              {
                time: new Date().toLocaleTimeString('el-GR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }),
                text,
              },
              ...prev.slice(0, 14),
            ]);
          } else {
            interim = `${interim} ${text}`.trim();
          }
        }
        setCaptionStatus(interim ? `«${interim}»` : 'Ακρόαση ενεργή...');
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed') {
          stopLiveCaptions();
          setError('Δεν δόθηκε άδεια μικροφώνου για τους ζωντανούς υπότιτλους.');
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
        // Fallback silently to MediaRecorder + AI transcription if browser speech service fails
        if (captionsActiveRef.current) {
          try {
            rec.onend = null;
            rec.abort();
          } catch {
            // ignore
          }
          captionRecognitionRef.current = null;
          void startLiveCaptionsFallback();
        }
      };

      rec.onend = () => {
        captionRecognitionRef.current = null;
        if (captionsActiveRef.current) {
          captionRestartTimerRef.current = window.setTimeout(() => {
            if (captionsActiveRef.current) {
              startBrowserLiveCaptions(Ctor);
            }
          }, 250);
        }
      };

      captionRecognitionRef.current = rec;
      rec.start();
    } catch {
      captionRecognitionRef.current = null;
      if (captionsActiveRef.current) {
        void startLiveCaptionsFallback();
      }
    }
  };

  const startLiveCaptions = async () => {
    setError(null);
    const SpeechRecCtor = getLiveSpeechRecognitionCtor();
    if (SpeechRecCtor) {
      captionsActiveRef.current = true;
      setCaptionsActive(true);
      setCaptionStatus('Ακρόαση ενεργή...');
      startBrowserLiveCaptions(SpeechRecCtor);
      return;
    }
    await startLiveCaptionsFallback();
  };

  // Accessibility Friction Report
  const handleCreateFrictionReport = async () => {
    if (!barrierDescription.trim()) {
      setError('Περίγραψε σύντομα το εμπόδιο προσβασιμότητας που συνάντησες.');
      return;
    }
    setGeneratingReport(true);
    setError(null);
    try {
      const draft = await createFrictionReportApi({
        serviceName: serviceName.trim() || 'Ψηφιακή υπηρεσία',
        pageUrl: pageUrl.trim(),
        barrierDescription: barrierDescription.trim(),
        screenBase64: screenMedia?.base64,
        screenMimeType: screenMedia?.mimeType,
        profile,
      });
      const fullReport: FrictionReport = {
        ...draft,
        id: `fr-${Date.now()}`,
        createdAt: new Date().toLocaleDateString('el-GR'),
        serviceName: serviceName.trim() || 'Ψηφιακή υπηρεσία',
        pageUrl: pageUrl.trim(),
        verifiedByUser: false,
      };
      setSavedReports((prev) => [fullReport, ...prev]);
      notifyFrictionReported();
      setBarrierDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Αποτυχία σύνταξης αναφοράς.');
    } finally {
      setGeneratingReport(false);
    }
  };

  const formatReportMarkdown = (r: FrictionReport) => `# Αναφορά Εμποδίου Προσβασιμότητας: ${r.title}
- Υπηρεσία: ${r.serviceName}
- Σελίδα: ${r.pageUrl || 'Δεν δηλώθηκε'}
- Σοβαρότητα: ${r.severity}
- Κριτήρια WCAG: ${r.wcagCriteria.join(', ')}
- Ημερομηνία: ${r.createdAt}

## Επίδραση στον χρήστη
${r.userImpact}

## Βήματα αναπαραγωγής
${r.stepsToReproduce.map((s, i) => `${i + 1}. ${s}`).join('\n')}

## Προτεινόμενη διόρθωση
${r.suggestedFix}

## Σημείωση Ιδιωτικότητας
${r.privacyNote}`;

  const handleCopyReport = async (r: FrictionReport) => {
    try {
      await navigator.clipboard.writeText(formatReportMarkdown(r));
      setCopiedId(r.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError('Δεν ήταν δυνατή η αντιγραφή.');
    }
  };

  const handleDownloadReport = (r: FrictionReport) => {
    const blob = new Blob([formatReportMarkdown(r)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `accessibility-friction-report-${r.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  const activateTile = (tile: 'camera' | 'color' | 'screen' | 'captions') => {
    setError(null);
    if (tile === 'camera') {
      setMode('vision_nav');
      setOpenTool('screen');
      void startCamera('environment');
    } else if (tile === 'color') {
      stopCamera();
      setMode('color_assist');
      setPickerActive(true);
      setOpenTool('screen');
      if (!screenMedia) {
        void handleLoadDemoPortal();
      }
    } else if (tile === 'screen') {
      stopCamera();
      setMode('step_guide');
      setOpenTool('screen');
    } else if (tile === 'captions') {
      stopCamera();
      setMode('captions');
      setOpenTool('captions');
    }
  };

  const openBuddyCustomizer = () => {
    stopCamera();
    stopScreenShare();
    setShowCustomizer(true);
  };

  if (showCustomizer) {
    return (
      <CustomizeBuddySection
        initialValue={profile.buddyCustomization}
        reduceMotion={profile.reduceMotion}
        onBack={() => setShowCustomizer(false)}
        onSave={(nextCustomization) => {
          onUpdateProfile({ buddyCustomization: nextCustomization });
          setShowCustomizer(false);
          setSavedBuddyNotice(true);
          window.setTimeout(() => setSavedBuddyNotice(false), 3200);
        }}
      />
    );
  }

  return (
    <div className="max-w-xl mx-auto px-5 pt-2 pb-8 space-y-5">
      {/* Gallery / File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleUploadScreenshot(file, false);
        }}
      />

      {/* Native Mobile Camera Capture (rear camera via capture="environment") */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void handleUploadScreenshot(file, true);
        }}
      />

      {/* Title + Customize My Buddy Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1
          className="text-3xl font-extrabold tracking-tight font-display"
          style={{ color: 'var(--brand-ink)' }}
        >
          Ο Buddy μου
        </h1>

        <button
          type="button"
          onClick={openBuddyCustomizer}
          className="min-h-[44px] px-4 py-2 rounded-full inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold font-display cursor-pointer border transition-transform active:scale-[0.98] whitespace-nowrap shrink-0"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--brand-ink)',
          }}
        >
          <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Customize My Buddy</span>
        </button>
      </div>

      {savedBuddyNotice && (
        <div
          role="status"
          aria-live="polite"
          className="px-4 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--tile-guide-sub)',
          }}
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Η εμφάνιση του Buddy σου αποθηκεύτηκε.</span>
        </div>
      )}

      {/* Centered Buddy Mascot + White Speech Bubble */}
      <div ref={buddyReplyRef} className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={openBuddyCustomizer}
          aria-label="Άνοιγμα προσαρμογής Buddy (Customize My Buddy)"
          title="Customize My Buddy"
          className="rounded-full p-1 cursor-pointer transition-transform hover:scale-[1.03] active:scale-[0.98]"
        >
          <CustomizableBuddyAvatar
            customization={profile.buddyCustomization}
            size={136}
            animate={!profile.reduceMotion}
          />
        </button>

        <div
          aria-live="polite"
          className="w-full p-5 rounded-[24px] border shadow-sm space-y-3 adaptive-prose"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="text-base leading-relaxed">
            <span className="font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Buddy:{' '}
            </span>
            {analyzing ? (
              <span className="inline-flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Σκέφτομαι και ελέγχω...
              </span>
            ) : (
              latestAssistant?.text
            )}
          </p>

          {latestAssistant?.nextSingleAction && (
            <div
              className="p-3.5 rounded-[16px]"
              style={{ backgroundColor: 'var(--tile-guide-bg)' }}
            >
              <div
                className="text-xs font-extrabold uppercase tracking-wide"
                style={{ color: 'var(--tile-guide-sub)' }}
              >
                Επόμενο μοναδικό βήμα
              </div>
              <p className="text-sm font-semibold mt-0.5">{latestAssistant.nextSingleAction}</p>
            </div>
          )}

          {latestAssistant?.colorGuidance && (
            <div
              className="p-3.5 rounded-[16px] text-sm space-y-1"
              style={{ backgroundColor: 'var(--tile-study-bg)' }}
            >
              <div className="font-bold" style={{ color: 'var(--tile-study-sub)' }}>
                {latestAssistant.colorGuidance.identifiedColor}
              </div>
              <p className="text-xs sm:text-sm">{latestAssistant.colorGuidance.meaningInContext}</p>
            </div>
          )}

          {latestAssistant?.screenElements && latestAssistant.screenElements.length > 0 && (
            <ul className="space-y-1.5 text-xs sm:text-sm">
              {latestAssistant.screenElements.slice(0, 4).map((el, i) => (
                <li
                  key={i}
                  className="p-2.5 rounded-xl"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <span className="font-bold">{el.label}</span> ({el.locationHint}): {el.purpose}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <ReadAloudButton
              compact
              text={latestAssistant?.text || ''}
              autoPlay={profile.autoReadAloud}
              label="Ανάγνωση"
            />
            {profile.hfaLearningConsent &&
              !profile.localOnlyMode &&
              latestAssistant &&
              latestAssistant.id !== 'welcome' && (
                <div className="inline-flex items-center gap-1.5" role="group" aria-label="Βοήθησε αυτή η απάντηση;">
                  <button
                    type="button"
                    onClick={() => {
                      notifyBuddyHelpful(true);
                      setRatedAssistantIds((prev) => ({ ...prev, [latestAssistant.id]: true }));
                    }}
                    aria-pressed={ratedAssistantIds[latestAssistant.id] === true}
                    className="min-h-[44px] px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor:
                        ratedAssistantIds[latestAssistant.id] === true
                          ? 'var(--tile-guide-bg)'
                          : 'var(--bg-subtle)',
                      color:
                        ratedAssistantIds[latestAssistant.id] === true
                          ? 'var(--tile-guide-sub)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    Βοήθησε
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      notifyBuddyHelpful(false);
                      setRatedAssistantIds((prev) => ({ ...prev, [latestAssistant.id]: false }));
                    }}
                    aria-pressed={ratedAssistantIds[latestAssistant.id] === false}
                    className="min-h-[44px] px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                    style={{
                      backgroundColor:
                        ratedAssistantIds[latestAssistant.id] === false
                          ? 'var(--tile-study-bg)'
                          : 'var(--bg-subtle)',
                      color:
                        ratedAssistantIds[latestAssistant.id] === false
                          ? 'var(--tile-study-sub)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    Όχι τόσο
                  </button>
                </div>
              )}
            {messages.length > 1 && (
              <button
                type="button"
                onClick={() => setOpenTool(openTool === 'history' ? 'none' : 'history')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Συνομιλία ({messages.length})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2x2 Pastel Quick-Mode Tiles matching My_Buddy_01_-_light.svg */}
      <div className="grid grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => activateTile('camera')}
          className="mitos-tile p-4 rounded-[24px] min-h-[126px] flex flex-col items-start justify-between gap-2 text-left cursor-pointer"
          style={{
            backgroundColor: 'var(--tile-todo-bg)',
            color: 'var(--tile-label)',
            outline:
              openTool === 'screen' && mode === 'vision_nav'
                ? '2px solid var(--tile-todo-sub)'
                : 'none',
          }}
        >
          <Camera className="w-7 h-7" style={{ color: 'var(--tile-todo-icon)' }} aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold font-display leading-tight">
              Κάμερα & Εικόνα
            </div>
            <div className="text-[11px] leading-snug font-medium" style={{ color: 'var(--tile-todo-sub)' }}>
              Τράβηξε φωτογραφία για ανάλυση
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => activateTile('color')}
          className="mitos-tile p-4 rounded-[24px] min-h-[126px] flex flex-col items-start justify-between gap-2 text-left cursor-pointer"
          style={{
            backgroundColor: 'var(--tile-study-bg)',
            color: 'var(--tile-label)',
            outline:
              (openTool === 'screen' && mode === 'color_assist') || profile.colorBlindSupport
                ? '2px solid var(--tile-study-sub)'
                : 'none',
          }}
        >
          <div className="w-full flex items-center justify-between gap-1">
            <Pipette className="w-7 h-7" style={{ color: 'var(--tile-study-icon)' }} aria-hidden="true" />
            {profile.colorBlindSupport && (
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                CVD
              </span>
            )}
          </div>
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold font-display leading-tight">
              Έλεγχος Χρώματος
            </div>
            <div className="text-[11px] leading-snug font-medium" style={{ color: 'var(--tile-study-sub)' }}>
              Ακριβή ονόματα χρωμάτων
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => activateTile('screen')}
          className="mitos-tile p-4 rounded-[24px] min-h-[126px] flex flex-col items-start justify-between gap-2 text-left cursor-pointer"
          style={{
            backgroundColor: 'var(--tile-lost-bg)',
            color: 'var(--tile-label)',
            outline:
              openTool === 'screen' && mode === 'step_guide'
                ? '2px solid var(--tile-lost-sub)'
                : 'none',
          }}
        >
          <Monitor className="w-7 h-7" style={{ color: 'var(--tile-lost-icon)' }} aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold font-display leading-tight">
              Οδηγός Οθόνης
            </div>
            <div className="text-[11px] leading-snug font-medium" style={{ color: 'var(--tile-lost-sub)' }}>
              Εξήγηση στιγμιότυπου οθόνης
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => activateTile('captions')}
          className="mitos-tile p-4 rounded-[24px] min-h-[126px] flex flex-col items-start justify-between gap-2 text-left cursor-pointer"
          style={{
            backgroundColor: 'var(--tile-guide-bg)',
            color: 'var(--tile-label)',
            outline: openTool === 'captions' ? '2px solid var(--tile-guide-sub)' : 'none',
          }}
        >
          <Volume2 className="w-7 h-7" style={{ color: 'var(--tile-guide-icon)' }} aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold font-display leading-tight">
              Φωνητική Ανάγνωση
            </div>
            <div className="text-[11px] leading-snug font-medium" style={{ color: 'var(--tile-guide-sub)' }}>
              Κείμενο σε ομιλία & υπότιτλοι
            </div>
          </div>
        </button>
      </div>

      {/* Subtle secondary tool pill for Accessibility Friction Reporting */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setOpenTool(openTool === 'friction' ? 'none' : 'friction')}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
          style={{
            backgroundColor: openTool === 'friction' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
            color: openTool === 'friction' ? 'var(--brand-ink)' : 'var(--text-secondary)',
          }}
        >
          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Αναφορά εμποδίου προσβασιμότητας (WCAG)</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl border text-sm"
          style={{
            backgroundColor: 'var(--status-alert-bg)',
            borderColor: 'var(--status-alert)',
            color: 'var(--status-alert)',
          }}
        >
          {error}
        </div>
      )}

      {/* Expandable Tool Panel: Screen Share + Photo + Real Canvas Color Inspector */}
      {openTool === 'screen' && (
        <section
          className="p-5 rounded-[28px] border space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              {mode === 'color_assist'
                ? 'Έλεγχος Χρώματος & Αντίθεσης'
                : mode === 'vision_nav'
                ? 'Κάμερα & Ανάλυση Φωτογραφίας'
                : 'Οδηγός Οθόνης Βήμα-Βήμα'}
            </h2>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                stopScreenShare();
                setOpenTool('none');
              }}
              aria-label="Κλείσιμο εργαλείου"
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {!isCameraOpen ? (
              <button
                type="button"
                onClick={() => void startCamera(cameraFacing)}
                disabled={cameraLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                {cameraLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{cameraLoading ? 'Άνοιγμα κάμερας...' : 'Άνοιγμα κάμερας'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  color: 'var(--status-alert)',
                }}
              >
                <VideoOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Κλείσιμο κάμερας</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--tile-todo-bg)',
                color: 'var(--tile-todo-sub)',
              }}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Κάμερα συσκευής</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--tile-study-bg)',
                color: 'var(--tile-study-sub)',
              }}
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ανέβασμα εικόνας</span>
            </button>

            {!isScreenSharing ? (
              <button
                type="button"
                onClick={startScreenShare}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-lost-bg)',
                  color: 'var(--tile-lost-sub)',
                }}
              >
                <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Κοινή χρήση οθόνης</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={captureFromLiveScreen}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <span>Λήψη στιγμιότυπου</span>
                </button>
                <button
                  type="button"
                  onClick={stopScreenShare}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--status-alert-bg)',
                    color: 'var(--status-alert)',
                  }}
                >
                  <MonitorOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ανάκληση</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleLoadDemoPortal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>Παράδειγμα γραμματείας</span>
            </button>
          </div>

          {/* Live Mobile / Desktop Camera Viewfinder */}
          {isCameraOpen && (
            <div className="space-y-3">
              <div
                className="relative rounded-[22px] border-2 overflow-hidden bg-black"
                style={{ borderColor: 'var(--accent-primary)' }}
              >
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full max-h-80 object-cover block"
                />
                <button
                  type="button"
                  onClick={switchCamera}
                  aria-label="Εναλλαγή μπροστινής και πίσω κάμερας"
                  title="Εναλλαγή κάμερας"
                  className="absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer shadow-md"
                  style={{
                    backgroundColor: 'rgba(18, 12, 28, 0.72)',
                    color: '#ffffff',
                  }}
                >
                  <SwitchCamera className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={capturePhotoFromCamera}
                disabled={analyzing}
                className="w-full py-3.5 px-5 rounded-full text-sm sm:text-base font-extrabold font-display inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-transform active:scale-[0.98] disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                <Camera className="w-5 h-5" aria-hidden="true" />
                <span>Τράβηξε φωτογραφία για επεξεργασία</span>
              </button>
            </div>
          )}

          {isScreenSharing && (
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full rounded-2xl border max-h-56 object-contain bg-black"
              style={{ borderColor: 'var(--border-hairline)' }}
            />
          )}

          {screenMedia && !isCameraOpen && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>
                  Πάτησε πάνω στη φωτογραφία για άμεσο έλεγχο χρώματος.
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void startCamera(cameraFacing)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--tile-todo-bg)',
                      color: 'var(--tile-todo-sub)',
                    }}
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Νέα φωτογραφία</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerActive((v) => !v)}
                    className="px-3 py-1 rounded-full font-bold cursor-pointer"
                    style={{
                      backgroundColor: pickerActive ? 'var(--tile-study-bg)' : 'var(--bg-subtle)',
                      color: pickerActive ? 'var(--tile-study-sub)' : 'var(--text-secondary)',
                    }}
                  >
                    {pickerActive ? 'Επιθεωρητής: Ενεργός' : 'Επιθεωρητής: Κλειστός'}
                  </button>
                </div>
              </div>

              <div
                className="relative rounded-2xl border overflow-hidden"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <canvas
                  ref={canvasRef}
                  onClick={sampleCanvasAtEvent}
                  className={`w-full h-auto block ${pickerActive ? 'cursor-crosshair' : ''}`}
                />
                {inspectedColor && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white shadow"
                    style={{
                      left: `${inspectedColor.xPercent}%`,
                      top: `${inspectedColor.yPercent}%`,
                      backgroundColor: inspectedColor.hex,
                    }}
                  />
                )}
              </div>

              {inspectedColor && (
                <div
                  className="p-4 rounded-[20px] space-y-2.5"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-8 h-8 rounded-full border shrink-0"
                        style={{
                          backgroundColor: inspectedColor.hex,
                          borderColor: 'var(--border-strong)',
                        }}
                      />
                      <div>
                        <div className="text-sm font-bold">{inspectedColor.greekName}</div>
                        <div className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          {inspectedColor.hex} · Αντίθεση {inspectedColor.contrastWithWhite}:1
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        sendToBuddy(
                          `Εξήγησε τι σημαίνει το χρώμα ${inspectedColor.greekName} (${inspectedColor.hex}) σε αυτό το σημείο της οθόνης.`,
                          'color_assist'
                        )
                      }
                      disabled={analyzing}
                      className="px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      Εξήγηση χρώματος
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {inspectedColor.safeAlternatives.map((alt) => (
                      <div key={alt.hex} className="inline-flex items-center gap-1.5 text-xs">
                        <span
                          className="w-3.5 h-3.5 rounded-full border"
                          style={{ backgroundColor: alt.hex, borderColor: 'var(--border-strong)' }}
                        />
                        <span>{alt.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    sendToBuddy(
                      'Ποιο είναι το ένα και μοναδικό επόμενο βήμα σε αυτή την οθόνη;',
                      'step_guide'
                    )
                  }
                  disabled={analyzing}
                  className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--tile-guide-bg)',
                    color: 'var(--tile-guide-sub)',
                  }}
                >
                  Επόμενο βήμα
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendToBuddy(
                      'Περίγραψε καθαρά τη διάταξη της οθόνης, τα κουμπιά και τα κείμενα.',
                      'vision_nav'
                    )
                  }
                  disabled={analyzing}
                  className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--tile-lost-bg)',
                    color: 'var(--tile-lost-sub)',
                  }}
                >
                  Περιγραφή (Όραση/OCR)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendToBuddy(
                      'Εντόπισε όλα τα στοιχεία που βασίζονται σε χρώμα και εξήγησέ μου λεκτικά τι σημαίνουν.',
                      'color_assist'
                    )
                  }
                  disabled={analyzing}
                  className="px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--tile-study-bg)',
                    color: 'var(--tile-study-sub)',
                  }}
                >
                  Αποκωδικοποίηση χρωμάτων
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Expandable Tool Panel: Live Captions */}
      {openTool === 'captions' && (
        <section
          className="p-5 rounded-[28px] border space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Ζωντανοί υπότιτλοι
            </h2>
            <button
              type="button"
              onClick={() => setOpenTool('none')}
              aria-label="Κλείσιμο υπότιτλων"
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!captionsActive ? (
              <button
                type="button"
                onClick={startLiveCaptions}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--action-sage)',
                  color: 'var(--action-sage-text)',
                }}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>Έναρξη υπότιτλων</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopLiveCaptions}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold cursor-pointer"
                style={{
                  backgroundColor: 'var(--status-alert-bg)',
                  color: 'var(--status-alert)',
                }}
              >
                <Square className="w-4 h-4" aria-hidden="true" />
                <span>Διακοπή</span>
              </button>
            )}
            {captionStatus && (
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {captionStatus}
              </span>
            )}
          </div>

          <div
            aria-live="polite"
            className="min-h-[140px] max-h-[240px] overflow-y-auto p-4 rounded-[20px] space-y-2.5"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            {captionLines.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Οι υπότιτλοι θα εμφανιστούν εδώ μόλις ξεκινήσει η ακρόαση.
              </p>
            ) : (
              captionLines.map((line, i) => (
                <div key={i}>
                  <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                    {line.time}
                  </div>
                  <p className="text-base font-medium">{line.text}</p>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Expandable Tool Panel: Accessibility Friction Report (WCAG) */}
      {openTool === 'friction' && (
        <section
          className="p-5 rounded-[28px] border space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Αναφορά Εμποδίου (WCAG)
            </h2>
            <button
              type="button"
              onClick={() => setOpenTool('none')}
              aria-label="Κλείσιμο αναφοράς"
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder="Όνομα υπηρεσίας / ιστοσελίδας"
              className="w-full px-4 py-2.5 rounded-full text-sm focus:outline-none"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
            <input
              type="text"
              value={pageUrl}
              onChange={(e) => setPageUrl(e.target.value)}
              placeholder="URL (προαιρετικό)"
              className="w-full px-4 py-2.5 rounded-full text-sm focus:outline-none"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
            <textarea
              rows={3}
              value={barrierDescription}
              onChange={(e) => setBarrierDescription(e.target.value)}
              placeholder="Περίγραψε το εμπόδιο προσβασιμότητας..."
              className="w-full p-4 rounded-[20px] text-sm resize-y focus:outline-none"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setBarrierDescription(
                    'Οι καταστάσεις μαθημάτων φαίνονται μόνο με κόκκινες και πράσινες κουκκίδες χωρίς κείμενο, δυσκολεύοντας άτομα με αχρωματοψία.'
                  )
                }
                className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor: 'var(--tile-todo-bg)',
                  color: 'var(--tile-todo-sub)',
                }}
              >
                Παράδειγμα εμποδίου
              </button>
              <button
                type="button"
                onClick={handleCreateFrictionReport}
                disabled={generatingReport}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-extrabold cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                {generatingReport && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Σύνταξη αναφοράς</span>
              </button>
            </div>
          </div>

          {savedReports.length > 0 && (
            <div className="space-y-3 pt-2">
              {savedReports.slice(0, 3).map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-[20px] space-y-2"
                  style={{ backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm">{r.title}</div>
                    <span className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                      {r.severity}
                    </span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {r.wcagCriteria.join(' · ')}
                  </div>
                  <p className="text-xs">{r.suggestedFix}</p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopyReport(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      {copiedId === r.id ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === r.id ? 'Αντιγράφηκε' : 'Αντιγραφή'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadReport(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Markdown</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Expandable Full Conversation History */}
      {openTool === 'history' && (
        <section
          className="p-5 rounded-[28px] border space-y-3 shadow-sm max-h-72 overflow-y-auto"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              Ιστορικό συνομιλίας
            </h2>
            <button
              type="button"
              onClick={() => setOpenTool('none')}
              aria-label="Κλείσιμο ιστορικού"
              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {messages.map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-2xl text-sm"
              style={{
                backgroundColor: m.role === 'user' ? 'var(--tile-lost-bg)' : 'var(--bg-subtle)',
              }}
            >
              <div className="text-[11px] font-bold mb-0.5" style={{ color: 'var(--text-muted)' }}>
                {m.role === 'user' ? 'Εσύ' : 'Buddy'} · {m.timestamp}
              </div>
              <p>{m.text}</p>
            </div>
          ))}
        </section>
      )}

      {/* Bottom Chat Pill Input + Deep Plum Circular Mic/Send Button matching My Buddy SVG */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendToBuddy();
        }}
        className="flex items-center gap-2.5 pt-1"
      >
        <label htmlFor="buddy-pill-input" className="sr-only">
          Ρώτησε τον Buddy οτιδήποτε
        </label>
        <input
          id="buddy-pill-input"
          type="text"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder="Ρώτησε τον Buddy οτιδήποτε..."
          className="flex-1 h-12 px-5 rounded-full border text-sm sm:text-base shadow-sm focus:outline-none"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        />

        {chatInput.trim() ? (
          <button
            type="submit"
            disabled={analyzing}
            aria-label="Αποστολή μηνύματος στον Buddy"
            className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            {analyzing ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <VoiceRecorderButton
            variant="plum-circle"
            label="Ρώτησε τον Buddy με φωνή"
            onTranscript={(txt) => void sendToBuddy(txt)}
            onError={setError}
          />
        )}
      </form>
    </div>
  );
}
