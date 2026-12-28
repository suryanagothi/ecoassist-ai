import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CameraOff,
  FlipHorizontal2,
  RefreshCw,
  Upload,
  ScanEye,
  Film,
  Download,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Loader2,
  Send,
  MessageCircle,
} from 'lucide-react';
import type { CameraAnalysisResult, HistoryItem, SettingMode, Topic } from '../types';
import { getEntryById } from '../lib/search';
import { SDGBadge } from './SDGBadge';

interface CameraVideoStudioProps {
  settingMode: SettingMode;
  geminiConfigured: boolean;
  externalSnapshot: { dataUrl: string; label: string } | null;
  onClearExternalSnapshot: () => void;
  onAddHistory: (item: HistoryItem) => void;
  onCompleteAction: (entryId: string) => void;
  onUseVideoAsBackground?: (videoDataUrl: string) => void;
}

export function CameraVideoStudio({
  settingMode,
  geminiConfigured,
  externalSnapshot,
  onClearExternalSnapshot,
  onAddHistory,
  onCompleteAction,
  onUseVideoAsBackground,
}: CameraVideoStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [mirrored, setMirrored] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState<string>('Captured frame');
  const [userNote, setUserNote] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<CameraAnalysisResult | null>(null);
  const [analysisLatency, setAnalysisLatency] = useState<number | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Follow-up Q&A chat specifically tied to the uploaded/captured image
  const [imageChat, setImageChat] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [imageChatInput, setImageChatInput] = useState('');
  const [imageChatSending, setImageChatSending] = useState(false);

  // Image-to-video animation state
  const [videoPrompt, setVideoPrompt] = useState(
    'Gentle natural sunlight shimmers across the scene as leaves sway softly and clean water ripples calmly.'
  );
  const [videoDuration, setVideoDuration] = useState<number>(5);
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoLatency, setVideoLatency] = useState<number | null>(null);

  useEffect(() => {
    if (externalSnapshot) {
      setSnapshotUrl(externalSnapshot.dataUrl);
      setSnapshotLabel(externalSnapshot.label);
      setAnalysis(null);
      setAnalysisError(null);
      setGeneratedVideoUrl(null);
      setVideoError(null);
      onClearExternalSnapshot();
    }
  }, [externalSnapshot, onClearExternalSnapshot]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }

  async function startCamera(nextFacing: 'environment' | 'user' = facingMode) {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera API is unavailable in this browser or context. You can upload a photo instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setFacingMode(nextFacing);
      setMirrored(nextFacing === 'user');
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Could not open camera: ${err.message}. Try allowing permission or upload a photo.`
          : 'Could not open camera. Try allowing permission or upload a photo.'
      );
    }
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const canvas = document.createElement('canvas');
    // Limit longest edge to 1280px for fast, accurate upload
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (mirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setSnapshotUrl(dataUrl);
    setSnapshotLabel(`Camera snapshot (${canvas.width}×${canvas.height})`);
    setAnalysis(null);
    setAnalysisError(null);
    setImageChat([]);
    setGeneratedVideoUrl(null);
    setVideoError(null);
    void analyzeSnapshot(dataUrl);
  }

  function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCameraError('Please select a valid PNG, JPEG, or WebP image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const uploadedUrl = reader.result;
        setSnapshotUrl(uploadedUrl);
        setSnapshotLabel(file.name);
        setAnalysis(null);
        setAnalysisError(null);
        setImageChat([]);
        setGeneratedVideoUrl(null);
        setVideoError(null);
        setCameraError(null);
        // Auto-analyze immediately on upload so user gets instant suggestions
        void analyzeSnapshot(uploadedUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function analyzeSnapshot(targetUrl?: string) {
    const imageToAnalyze = targetUrl || snapshotUrl;
    if (!imageToAnalyze || analyzing) return;
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysis(null);

    try {
      const response = await fetch('/api/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: imageToAnalyze,
          note: userNote.trim(),
          settingMode,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setAnalysisError(payload.message || payload.error || 'Image analysis failed.');
        return;
      }

      const result = payload.analysis as CameraAnalysisResult;
      setAnalysis(result);
      setAnalysisLatency(payload.latencyMs || null);

      onAddHistory({
        id: `cam-${Date.now()}`,
        timestamp: Date.now(),
        question: userNote.trim()
          ? `Camera analysis: ${userNote.trim()}`
          : `Camera analysis: ${result.issueDetected}`,
        answer: `${result.summary}\n\nSolutions:\n${result.solutions.map((s) => `• ${s}`).join('\n')}`,
        matched: result.topic !== 'other' && result.matchedEntryIds.length > 0,
        entryId: result.matchedEntryIds[0],
        topic: result.topic !== 'other' ? (result.topic as Topic) : undefined,
        sdgs: result.sdgs,
        ecosystemPart: result.ecosystemPart,
        source: 'camera-vision',
        latencyMs: payload.latencyMs,
        imagePreviewUrl: imageToAnalyze,
        cameraDiagnosis: result,
      });
    } catch {
      setAnalysisError(
        'Could not reach the EcoAssist server. Start the backend server with GEMINI_API_KEY configured to enable vision analysis.'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleImageChatSubmit(e: FormEvent) {
    e.preventDefault();
    const q = imageChatInput.trim();
    if (!q || !snapshotUrl || imageChatSending) return;

    const nextHistory = [...imageChat, { role: 'user' as const, text: q }];
    setImageChat(nextHistory);
    setImageChatInput('');
    setImageChatSending(true);

    try {
      const response = await fetch('/api/chat-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: snapshotUrl,
          analysisSummary: analysis ? `${analysis.issueDetected}: ${analysis.summary}` : '',
          history: nextHistory,
          question: q,
          settingMode,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setImageChat((prev) => [
          ...prev,
          { role: 'assistant', text: payload.message || 'Could not answer follow-up question.' },
        ]);
        return;
      }
      setImageChat((prev) => [...prev, { role: 'assistant', text: payload.answer }]);
    } catch {
      setImageChat((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Could not reach the server to continue chatting about this image.',
        },
      ]);
    } finally {
      setImageChatSending(false);
    }
  }

  async function animateIntoVideo() {
    if (!snapshotUrl || generatingVideo) return;
    setGeneratingVideo(true);
    setVideoError(null);
    setGeneratedVideoUrl(null);

    try {
      const response = await fetch('/api/animate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: snapshotUrl,
          prompt: videoPrompt.trim(),
          duration: videoDuration,
          aspectRatio: videoAspect,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setVideoError(payload.message || payload.error || 'Video generation failed.');
        return;
      }
      setGeneratedVideoUrl(payload.videoDataUrl);
      setVideoLatency(payload.latencyMs || null);
    } catch {
      setVideoError(
        'Could not reach the EcoAssist server for Gemini Omni 1.2 Flash video generation.'
      );
    } finally {
      setGeneratingVideo(false);
    }
  }

  const severityStyles = {
    low: 'bg-[#E6F2EC] text-[#1E563B]',
    medium: 'bg-[#FDF3E3] text-[#8F5910]',
    high: 'bg-[#FCE8E6] text-[#9A2E25]',
  };

  return (
    <section
      id="camera-studio"
      aria-label="Camera Vision & Video Studio"
      className="rounded-2xl border border-[#D9E2D8] bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#1B3227]">
            Camera &amp; Video Studio
          </h2>
          <p className="text-xs text-[#4E6558]">
            Attach your camera or upload an image to diagnose sustainability issues and animate frames into video
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <span className="rounded-full bg-[#E6F2F6] px-2.5 py-1 font-medium text-[#1D6F8A]">
            Vision: gemini-3.5-flash-lite
          </span>
          <span className="rounded-full bg-[#F3EBF8] px-2.5 py-1 font-medium text-[#5F3C80]">
            Video: gemini-omni-1.2-flash
          </span>
        </div>
      </div>

      {!geminiConfigured && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#EED8B5] bg-[#FEF8EE] px-3.5 py-2.5 text-xs text-[#6B4A14]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B57116]" />
          <span>
            Live camera preview and frame capture work right now. To run AI vision diagnosis or animate images into video, add a server-side{' '}
            <code className="rounded bg-white/80 px-1 font-mono">GEMINI_API_KEY</code> in{' '}
            <code className="rounded bg-white/80 px-1 font-mono">.env</code> and restart the server.
          </span>
        </div>
      )}

      <div className="mt-4 grid gap-5 lg:grid-cols-12">
        {/* LEFT: Live Camera Preview + Controls */}
        <div className="space-y-3 lg:col-span-6">
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#D4E0D4] bg-[#1D2B24]">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'} ${
                mirrored ? '-scale-x-100' : ''
              }`}
            />
            {!cameraActive && !snapshotUrl && (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center text-[#D8E5DA]">
                <Camera className="mb-2 h-8 w-8 opacity-75" />
                <p className="text-sm font-medium">No camera attached yet</p>
                <p className="mt-1 text-xs text-[#A9BEB0]">
                  Click “Attach Camera” to inspect a leaking tap, clutter, lights left on, or waste bin — or upload a photo.
                </p>
              </div>
            )}
            {!cameraActive && snapshotUrl && (
              <img
                src={snapshotUrl}
                alt={snapshotLabel}
                className="h-full w-full object-contain bg-[#16211B]"
              />
            )}
            {cameraActive && (
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Live camera · {facingMode === 'user' ? 'Front' : 'Rear'}
              </span>
            )}
          </div>

          {cameraError && (
            <p className="rounded-xl border border-[#EBC9C5] bg-[#FDF4F2] px-3 py-2 text-xs text-[#8E352A]">
              {cameraError}
            </p>
          )}

          {/* Camera toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#23543E]"
              >
                <Camera className="h-4 w-4" /> Attach Camera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={captureFrame}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#23543E]"
                >
                  <Sparkles className="h-4 w-4" /> Capture Frame
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void startCamera(facingMode === 'environment' ? 'user' : 'environment')
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8CB] bg-[#FAFBF9] px-3 py-2 text-xs font-medium text-[#1B3227] hover:bg-[#EEF3EC]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Switch Lens
                </button>
                <button
                  type="button"
                  onClick={() => setMirrored((m) => !m)}
                  aria-pressed={mirrored}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8CB] bg-[#FAFBF9] px-3 py-2 text-xs font-medium text-[#1B3227] hover:bg-[#EEF3EC]"
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" /> Mirror
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5C9C4] bg-[#FDF5F3] px-3 py-2 text-xs font-medium text-[#8C3B2D] hover:bg-[#F9E8E4]"
                >
                  <CameraOff className="h-3.5 w-3.5" /> Stop
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8CB] bg-white px-3 py-2 text-xs font-medium text-[#1B3227] hover:bg-[#EEF3EC]"
            >
              <Upload className="h-3.5 w-3.5" /> Upload Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          {/* Active snapshot preview strip */}
          {snapshotUrl && cameraActive && (
            <div className="flex items-center gap-3 rounded-xl border border-[#DCE5DC] bg-[#FAFBF9] p-2.5">
              <img
                src={snapshotUrl}
                alt="Latest captured snapshot"
                className="h-14 w-24 rounded-lg object-cover border border-[#D4E0D4]"
              />
              <div className="min-w-0 flex-1 text-xs">
                <p className="truncate font-semibold text-[#1B3227]">{snapshotLabel}</p>
                <p className="text-[#5B7265]">Ready to analyze or animate</p>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Analyze Problem + Animate Image into Video */}
        <div className="space-y-4 lg:col-span-6">
          {/* 1. Problem Analysis Card */}
          <div className="rounded-2xl border border-[#E2EAE1] bg-[#FAFBF9] p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#1B3227]">
              <ScanEye className="h-4 w-4 text-[#1D6F8A]" />
              1. Analyze the Problem &amp; Solutions
            </h3>
            <p className="mt-0.5 text-[11px] text-[#5B7265]">
              Tailored for <strong className="capitalize">{settingMode}</strong> · Uses only what is visibly seen
            </p>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={userNote}
                onChange={(e) => setUserNote(e.target.value)}
                placeholder="Optional note (e.g., hostel sink, study desk, trash bin)…"
                className="flex-1 rounded-xl border border-[#CBD8CB] bg-white px-3 py-2 text-xs text-[#1B3227] placeholder:text-[#7A8F82]"
              />
              <button
                type="button"
                onClick={() => void analyzeSnapshot()}
                disabled={!snapshotUrl || analyzing}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1D6F8A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#16586D] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Analyzing…
                  </>
                ) : (
                  <>
                    <ScanEye className="h-3.5 w-3.5" /> Analyze Frame
                  </>
                )}
              </button>
            </div>

            {analysisError && (
              <p className="mt-2.5 rounded-lg border border-[#EED8B5] bg-[#FEF8EE] px-3 py-2 text-xs text-[#724D12]">
                {analysisError}
              </p>
            )}

            {analysis && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-[#DCE5DC] bg-white p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#1B3227]">
                    {analysis.issueDetected}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      severityStyles[analysis.severity]
                    }`}
                  >
                    {analysis.severity} priority
                  </span>
                </div>
                <p className="leading-relaxed text-[#3F564A]">{analysis.summary}</p>
                <div>
                  <p className="font-semibold text-[#1B3227]">Suggested solutions:</p>
                  <ul className="mt-1 space-y-1 text-[#3F564A]">
                    {analysis.solutions.map((sol, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D6A4F]" />
                        <span>{sol}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {analysis.matchedEntryIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {analysis.matchedEntryIds.map((id) => {
                      const entry = getEntryById(id);
                      if (!entry) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onCompleteAction(id)}
                          className="rounded-full bg-[#EEF3EC] px-2.5 py-1 text-[11px] font-semibold text-[#2D6A4F] hover:bg-[#DDECE3]"
                        >
                          + Log action: {entry.actionTitle}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EAEFEA] pt-2">
                  {analysis.sdgs.map((code) => (
                    <SDGBadge key={code} code={code} compact />
                  ))}
                  {analysisLatency !== null && (
                    <span className="font-mono-num ml-auto text-[10px] text-[#6B8073]">
                      {analysisLatency}ms
                    </span>
                  )}
                </div>
                {analysis.confidenceNote && (
                  <p className="text-[10px] italic text-[#63786C]">{analysis.confidenceNote}</p>
                )}
              </div>
            )}

            {/* Follow-up Chat Box to continue asking questions about this exact image */}
            {snapshotUrl && (
              <div className="mt-3 rounded-xl border border-[#C9DEC9] bg-white p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1B3227]">
                  <MessageCircle className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  Ask follow-up questions about this image
                </p>

                {imageChat.length > 0 && (
                  <div className="eco-scroll mt-2 max-h-40 space-y-2 overflow-y-auto pr-1 text-xs">
                    {imageChat.map((m, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg px-2.5 py-1.5 leading-relaxed ${
                          m.role === 'user'
                            ? 'ml-6 bg-[#2D6A4F] text-white'
                            : 'mr-6 border border-[#E2EAE1] bg-[#F5F9F4] text-[#1B3227]'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))}
                    {imageChatSending && (
                      <p className="text-[11px] italic text-[#5B7265]">Thinking about the image…</p>
                    )}
                  </div>
                )}

                <form onSubmit={handleImageChatSubmit} className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={imageChatInput}
                    onChange={(e) => setImageChatInput(e.target.value)}
                    disabled={imageChatSending}
                    placeholder="e.g., How do I fix this temporarily? What tool do I need?"
                    className="flex-1 rounded-lg border-2 border-[#2D6A4F]/35 bg-[#FAFBF9] px-2.5 py-1.5 text-xs text-[#1B3227] focus:border-[#2D6A4F] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={imageChatSending || !imageChatInput.trim()}
                    aria-label="Send image follow-up"
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#2D6A4F] px-3 text-xs font-semibold text-white transition hover:bg-[#23543E] disabled:opacity-45"
                  >
                    <Send className="h-3 w-3" />
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* 2. Animate Image into Video (Gemini Omni 1.2 Flash) */}
          <div className="rounded-2xl border border-[#E2EAE1] bg-[#FAFBF9] p-4">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#1B3227]">
              <Film className="h-4 w-4 text-[#5F3C80]" />
              2. Animate Image into Video
            </h3>
            <p className="mt-0.5 text-[11px] text-[#5B7265]">
              Turn any snapshot (or your living 2D/3D ecosystem!) into a short clip with Gemini Omni 1.2 Flash
            </p>

            <textarea
              value={videoPrompt}
              onChange={(e) => setVideoPrompt(e.target.value)}
              rows={2}
              aria-label="Motion prompt for video animation"
              className="mt-2.5 w-full rounded-xl border border-[#CBD8CB] bg-white px-3 py-2 text-xs text-[#1B3227] placeholder:text-[#7A8F82]"
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <label className="flex items-center gap-1 text-[#4E6558]">
                  <span>Length</span>
                  <select
                    value={videoDuration}
                    onChange={(e) => setVideoDuration(Number(e.target.value))}
                    className="rounded-lg border border-[#CBD8CB] bg-white px-2 py-1 text-xs font-medium text-[#1B3227]"
                  >
                    <option value={3}>3s</option>
                    <option value={5}>5s</option>
                    <option value={8}>8s</option>
                    <option value={10}>10s</option>
                  </select>
                </label>

                <label className="flex items-center gap-1 text-[#4E6558]">
                  <span>Ratio</span>
                  <select
                    value={videoAspect}
                    onChange={(e) => setVideoAspect(e.target.value as '16:9' | '9:16')}
                    className="rounded-lg border border-[#CBD8CB] bg-white px-2 py-1 text-xs font-medium text-[#1B3227]"
                  >
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() => void animateIntoVideo()}
                disabled={!snapshotUrl || generatingVideo}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5F3C80] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#4B2E66] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {generatingVideo ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Animating…
                  </>
                ) : (
                  <>
                    <Film className="h-3.5 w-3.5" /> Animate into Video
                  </>
                )}
              </button>
            </div>

            {videoError && (
              <p className="mt-2.5 rounded-lg border border-[#EED8B5] bg-[#FEF8EE] px-3 py-2 text-xs text-[#724D12]">
                {videoError}
              </p>
            )}

            {generatedVideoUrl && (
              <div className="mt-3 space-y-2 rounded-xl border border-[#DCE5DC] bg-white p-2.5">
                <video
                  src={generatedVideoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full rounded-lg bg-black"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B7265]">
                  <span className="font-mono-num">
                    {videoDuration}s · {videoAspect}
                    {videoLatency ? ` · ${(videoLatency / 1000).toFixed(1)}s render` : ''}
                  </span>
                  <div className="flex items-center gap-3">
                    {onUseVideoAsBackground && (
                      <button
                        type="button"
                        onClick={() => onUseVideoAsBackground(generatedVideoUrl)}
                        className="inline-flex items-center gap-1 font-semibold text-[#5F3C80] hover:underline"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Set as Dashboard Background
                      </button>
                    )}
                    <a
                      href={generatedVideoUrl}
                      download="ecoassist-animated.mp4"
                      className="inline-flex items-center gap-1 font-semibold text-[#2D6A4F] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" /> Download MP4
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
