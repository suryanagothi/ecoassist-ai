import { useEffect, useRef, useState } from 'react';
import { GoogleGenAI, type Session } from '@google/genai';
import { Mic, MicOff, Volume2, X, Radio, AlertCircle } from 'lucide-react';
import type { HistoryItem, SettingMode } from '../types';
import { findLocalMatch } from '../lib/search';

interface VoiceModalProps {
  open: boolean;
  settingMode: SettingMode;
  geminiConfigured: boolean;
  onClose: () => void;
  onAddHistory: (item: HistoryItem) => void;
}

type VoiceStatus = 'idle' | 'connecting' | 'live' | 'fallback-listening' | 'error';

function floatTo16BitPCMBase64(float32Array: Float32Array): string {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PCM24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length / 2;
  const out = new Float32Array(new ArrayBuffer(len * 4));
  for (let i = 0; i < len; i++) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let val = (hi << 8) | lo;
    if (val >= 0x8000) val -= 0x10000;
    out[i] = val / 0x8000;
  }
  return out;
}

export function VoiceModal({
  open,
  settingMode,
  geminiConfigured,
  onClose,
  onAddHistory,
}: VoiceModalProps) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [modeLabel, setModeLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [userTranscript, setUserTranscript] = useState('');
  const [aiTranscript, setAiTranscript] = useState('');

  const sessionRef = useRef<Session | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const userBufferRef = useRef('');
  const aiBufferRef = useRef('');

  useEffect(() => {
    if (!open) {
      cleanupAll();
      setStatus('idle');
      setErrorMsg(null);
      setUserTranscript('');
      setAiTranscript('');
    }
    return () => {
      cleanupAll();
    };
  }, [open]);

  function clearAudioQueue() {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
  }

  function cleanupAll() {
    try {
      sessionRef.current?.close();
    } catch {
      // ignore
    }
    sessionRef.current = null;

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    clearAudioQueue();
    if (playbackCtxRef.current) {
      playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function schedulePCMPlayback(base64Data: string) {
    if (!playbackCtxRef.current) {
      playbackCtxRef.current = new AudioContext({ sampleRate: 24000 });
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
    const ctx = playbackCtxRef.current;
    const samples = base64PCM24kToFloat32(base64Data);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    source.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  }

  async function startGeminiLive() {
    setErrorMsg(null);
    setStatus('connecting');
    setModeLabel('Gemini 4 Live (v1beta ephemeral token)');
    userBufferRef.current = '';
    aiBufferRef.current = '';
    setUserTranscript('');
    setAiTranscript('');

    try {
      const tokenRes = await fetch('/api/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settingMode }),
      });
      const tokenPayload = await tokenRes.json();
      if (!tokenRes.ok || !tokenPayload.token) {
        throw new Error(tokenPayload.message || 'Could not obtain Live API ephemeral token.');
      }

      const ai = new GoogleGenAI({
        apiKey: tokenPayload.token,
        httpOptions: { apiVersion: 'v1beta' },
      });

      const session = await ai.live.connect({
        model: tokenPayload.model || 'gemini-4-live',
        config: {
          responseModalities: ['audio' as never],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setStatus('live');
          },
          onmessage: (msg) => {
            const content = msg.serverContent;
            if (!content) return;

            if (content.interrupted) {
              clearAudioQueue();
            }

            if (content.modelTurn?.parts) {
              for (const part of content.modelTurn.parts) {
                if (part.inlineData?.data) {
                  schedulePCMPlayback(part.inlineData.data);
                }
              }
            }

            if (content.inputTranscription?.text) {
              userBufferRef.current += content.inputTranscription.text;
              setUserTranscript(userBufferRef.current);
            }

            if (content.outputTranscription?.text) {
              aiBufferRef.current += content.outputTranscription.text;
              setAiTranscript(aiBufferRef.current);
            }

            if (content.turnComplete && userBufferRef.current.trim()) {
              const q = userBufferRef.current.trim();
              const a = aiBufferRef.current.trim() || '(Spoken reply delivered)';
              const match = findLocalMatch(q);
              onAddHistory({
                id: `voice-${Date.now()}`,
                timestamp: Date.now(),
                question: q,
                answer: a,
                matched: Boolean(match),
                entryId: match?.entry.id,
                topic: match?.entry.topic,
                sdgs: match?.entry.sdgs || [],
                ecosystemPart: match?.entry.ecosystemPart,
                source: 'gemini-live-voice',
              });
              userBufferRef.current = '';
              aiBufferRef.current = '';
            }
          },
          onerror: (err) => {
            setErrorMsg(`Live voice connection error: ${err?.message || 'Unexpected error'}`);
            setStatus('error');
          },
          onclose: () => {
            setStatus((prev) => (prev === 'live' ? 'idle' : prev));
          },
        },
      });
      sessionRef.current = session;

      // Capture 16kHz mono PCM microphone stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (event) => {
        if (!sessionRef.current) return;
        const input = event.inputBuffer.getChannelData(0);
        const base64 = floatTo16BitPCMBase64(input);
        sessionRef.current.sendRealtimeInput({
          audio: { data: base64, mimeType: 'audio/pcm;rate=16000' },
        });
      };

      source.connect(processor);
      processor.connect(audioCtx.destination);
    } catch (err) {
      cleanupAll();
      setErrorMsg(
        err instanceof Error
          ? `${err.message} — you can use Browser Voice Fallback below.`
          : 'Live API voice unavailable — try Browser Voice Fallback below.'
      );
      setStatus('error');
    }
  }

  function startBrowserVoiceFallback() {
    setErrorMsg(null);
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg(
        'Browser speech recognition is not supported in this browser. Try Chrome/Edge or configure GEMINI_API_KEY for Gemini 4 Live.'
      );
      setStatus('error');
      return;
    }

    const recognition = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (event: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
      onerror: (event: { error: string }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    })();

    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    setModeLabel('Browser Speech + Offline KB fallback');
    setStatus('fallback-listening');
    setUserTranscript('');
    setAiTranscript('');

    recognition.onresult = (event) => {
      const spoken = event.results[0][0].transcript;
      setUserTranscript(spoken);

      const match = findLocalMatch(spoken);
      const replyText = match
        ? `${match.entry.answer} Practical ${settingMode} step: ${
            settingMode === 'hostel' ? match.entry.hostelAction : match.entry.homeAction
          }`
        : "I couldn't find a matching entry in the EcoAssist knowledge base for that question. Try asking about water, electricity, waste, recycling, or climate change.";

      setAiTranscript(replyText);

      onAddHistory({
        id: `voice-fb-${Date.now()}`,
        timestamp: Date.now(),
        question: spoken,
        answer: replyText,
        matched: Boolean(match),
        entryId: match?.entry.id,
        topic: match?.entry.topic,
        sdgs: match?.entry.sdgs || [],
        ecosystemPart: match?.entry.ecosystemPart,
        source: 'voice-offline-fallback',
      });

      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(replyText);
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      }
    };

    recognition.onerror = (ev) => {
      setErrorMsg(`Speech recognition error: ${ev.error}`);
      setStatus('error');
    };

    recognition.onend = () => {
      setStatus((prev) => (prev === 'fallback-listening' ? 'idle' : prev));
    };

    recognition.start();
  }

  function handleStop() {
    cleanupAll();
    setStatus('idle');
  }

  if (!open) return null;

  const isActive = status === 'live' || status === 'connecting' || status === 'fallback-listening';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Conversation with EcoAssist AI"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#122019]/45 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#D4E0D4] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1B3227]">
              Voice Conversation
            </h2>
            <p className="mt-0.5 text-xs text-[#4E6558]">
              Real-time audio via Gemini 4 Live (ephemeral token) with offline browser speech fallback
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              cleanupAll();
              onClose();
            }}
            aria-label="Close voice dialog"
            className="rounded-full p-1.5 text-[#556B5F] hover:bg-[#EEF3EC] hover:text-[#1B3227]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status visualizer */}
        <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-[#E2EAE1] bg-[#F6F9F5] px-4 py-8 text-center">
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full transition-all ${
              status === 'live' || status === 'fallback-listening'
                ? 'bg-[#2D6A4F] text-white shadow-lg ring-8 ring-[#2D6A4F]/15'
                : status === 'connecting'
                  ? 'bg-[#D98B2B] text-white animate-pulse'
                  : 'bg-[#E4ECE3] text-[#2D6A4F]'
            }`}
          >
            {status === 'live' || status === 'fallback-listening' ? (
              <Radio className="h-9 w-9" />
            ) : status === 'connecting' ? (
              <Volume2 className="h-9 w-9" />
            ) : (
              <Mic className="h-9 w-9" />
            )}
          </div>

          <p className="mt-4 text-sm font-semibold text-[#1B3227]">
            {status === 'idle' && 'Ready to talk'}
            {status === 'connecting' && 'Connecting to Gemini 4 Live…'}
            {status === 'live' && 'Listening live — speak naturally'}
            {status === 'fallback-listening' && 'Listening (browser speech)…'}
            {status === 'error' && 'Connection paused'}
          </p>
          {modeLabel && <p className="mt-1 text-[11px] text-[#5B7265]">{modeLabel}</p>}
          <p className="mt-1 text-[11px] text-[#6D8276]">
            Tip: use headphones during live duplex audio to prevent echo.
          </p>
        </div>

        {/* Transcripts */}
        {(userTranscript || aiTranscript) && (
          <div className="mt-4 space-y-2 rounded-xl border border-[#E2EAE1] bg-[#FAFBF9] p-3 text-xs">
            {userTranscript && (
              <p>
                <strong className="text-[#1B3227]">You:</strong>{' '}
                <span className="text-[#4E6558]">{userTranscript}</span>
              </p>
            )}
            {aiTranscript && (
              <p>
                <strong className="text-[#2D6A4F]">EcoAssist:</strong>{' '}
                <span className="text-[#2C4237]">{aiTranscript}</span>
              </p>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#EED8B5] bg-[#FEF8EE] px-3 py-2.5 text-xs text-[#6B4A14]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B57116]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {!isActive ? (
            <>
              <button
                type="button"
                onClick={() => void startGeminiLive()}
                disabled={!geminiConfigured}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2D6A4F] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#23543E] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Mic className="h-4 w-4" /> Start Gemini 4 Live
              </button>
              <button
                type="button"
                onClick={startBrowserVoiceFallback}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C6D8C8] bg-[#EEF3EC] px-4 py-2.5 text-xs font-semibold text-[#1B3227] transition hover:bg-[#DFEBE0]"
              >
                <Volume2 className="h-4 w-4 text-[#2D6A4F]" /> Speak (Offline KB Fallback)
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex items-center gap-2 rounded-xl bg-[#9A3A2E] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#7E2D23]"
            >
              <MicOff className="h-4 w-4" /> Stop Session
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
