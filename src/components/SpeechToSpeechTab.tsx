import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Loader2,
  Mic,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { VOICE_PRESETS } from '../constants/presets';
import {
  formatDuration,
  formatFileSize,
  getAudioDuration,
  getSupportedRecorderMimeType,
  processLocalVoicePreset,
  validateAudioFile,
} from '../lib/audio';
import { generateColabSTS } from '../services/colabApi';
import { saveAudioToDevice } from '../services/fileSaver';
import type { AppSettings, AudioClip } from '../types';
import { AudioPlayerCard } from './AudioPlayerCard';
import { ErrorBanner } from './ErrorBanner';
import { VoicePresetSelector } from './VoicePresetSelector';

interface SpeechToSpeechTabProps {
  settings: AppSettings;
  onClipSaved: (clip: AudioClip) => Promise<void>;
  onToast: (type: 'success' | 'info' | 'error', message: string) => void;
}

interface SourceAudio {
  blob: Blob;
  name: string;
  durationSec: number;
  origin: 'recorded' | 'uploaded';
}

export function SpeechToSpeechTab({
  settings,
  onClipSaved,
  onToast,
}: SpeechToSpeechTabProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sourceAudio, setSourceAudio] = useState<SourceAudio | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState(
    settings.defaultVoice || VOICE_PRESETS[0].id
  );

  useEffect(() => {
    if (settings.defaultVoice) {
      setSelectedPresetId(settings.defaultVoice);
    }
  }, [settings.defaultVoice]);
  const [isConverting, setIsConverting] = useState(false);
  const [convertedClip, setConvertedClip] = useState<AudioClip | null>(null);
  const [error, setError] = useState<{ message: string; retryAction?: () => void } | null>(
    null
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const cleanupRecordingResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
      cleanupRecordingResources();
    };
  }, [cleanupRecordingResources]);

  const drawWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const renderFrame = () => {
      rafRef.current = requestAnimationFrame(renderFrame);
      analyser.getByteFrequencyData(dataArray);

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const barCount = 32;
      const step = Math.max(1, Math.floor(bufferLength / barCount));
      const gap = 4;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        const value = dataArray[i * step] ?? 0;
        const normalized = Math.max(0.12, value / 255);
        const barHeight = normalized * (height - 8);
        const x = i * (barWidth + gap);
        const y = (height - barHeight) / 2;

        ctx.fillStyle = i % 5 === 0 ? '#D97706' : '#10B981';
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 4);
        ctx.fill();
      }
    };

    renderFrame();
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    drawWaveform();
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isRecording, drawWaveform]);

  const startRecording = useCallback(async () => {
    setError(null);
    setConvertedClip(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError({
        message:
          'متصفحك لا يدعم تسجيل الصوت المباشر. يمكنك رفع ملف صوتي من جهازك بدلاً من ذلك.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getSupportedRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const recordedDuration = Math.max(
          0.5,
          (Date.now() - recordingStartRef.current) / 1000
        );
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        cleanupRecordingResources();
        setIsRecording(false);

        if (blob.size === 0) {
          setError({
            message: 'لم يتم التقاط أي صوت. يرجى التأكد من الميكروفون والمحاولة مجدداً.',
            retryAction: () => {
              void startRecording();
            },
          });
          return;
        }

        const measuredDuration = await getAudioDuration(blob);
        setSourceAudio({
          blob,
          name: `تسجيل صوتي ${new Date().toLocaleTimeString('ar-DZ', {
            hour: '2-digit',
            minute: '2-digit',
          })}`,
          durationSec: measuredDuration > 0 ? measuredDuration : recordedDuration,
          origin: 'recorded',
        });
        onToast('success', 'تم تسجيل صوتك بنجاح! يمكنك معاينته أو تحويله الآن.');
      };

      recorder.onerror = () => {
        cleanupRecordingResources();
        setIsRecording(false);
        setError({
          message: 'حدث خطأ أثناء التسجيل الصوتي. يرجى المحاولة مرة أخرى.',
          retryAction: () => {
            void startRecording();
          },
        });
      };

      // Set up live waveform visualizer via Web Audio AnalyserNode
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        audioCtxRef.current = audioCtx;
        analyserRef.current = analyser;
      }

      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      recorder.start(150);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((Date.now() - recordingStartRef.current) / 1000);
      }, 100);
    } catch (err) {
      cleanupRecordingResources();
      setIsRecording(false);
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      setError({
        message: isDenied
          ? 'تم رفض إذن الميكروفون. يرجى السماح بالوصول للميكروفون من إعدادات المتصفح ثم إعادة المحاولة.'
          : 'تعذر تشغيل الميكروفون. تأكد من توصيله وعدم استخدامه في تطبيق آخر.',
        retryAction: () => {
          void startRecording();
        },
      });
    }
  }, [cleanupRecordingResources, drawWaveform, onToast]);

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setConvertedClip(null);

    const validation = validateAudioFile(file);
    if (!validation.valid) {
      setError({
        message: validation.error,
        retryAction: () => fileInputRef.current?.click(),
      });
      return;
    }

    const durationSec = await getAudioDuration(file);
    setSourceAudio({
      blob: file,
      name: file.name,
      durationSec,
      origin: 'uploaded',
    });
    onToast('success', 'تم رفع الملف الصوتي بنجاح وهو جاهز للمعاينة والتحويل.');
  };

  const handleConvert = async () => {
    if (!sourceAudio) {
      setError({
        message: 'يرجى تسجيل صوتك أو رفع ملف صوتي أولاً قبل التحويل.',
      });
      return;
    }

    const preset =
      VOICE_PRESETS.find((p) => p.id === selectedPresetId) ?? VOICE_PRESETS[0];

    setError(null);
    setIsConverting(true);

    try {
      let outputBlob: Blob;
      let outputDuration = sourceAudio.durationSec;
      const useColab =
        settings.activeProvider === 'colab' &&
        settings.colabBaseUrl.trim().length > 0;

      if (useColab) {
        outputBlob = await generateColabSTS({
          baseUrl: settings.colabBaseUrl,
          audioBlob: sourceAudio.blob,
          targetVoice: preset.id,
        });
        const measured = await getAudioDuration(outputBlob);
        if (measured > 0) outputDuration = measured;
      } else {
        const processed = await processLocalVoicePreset(
          sourceAudio.blob,
          preset,
          sourceAudio.durationSec
        );
        outputBlob = processed.blob;
        outputDuration = processed.durationSec;
      }

      const clip: AudioClip = {
        id: crypto.randomUUID(),
        title: `${preset.nameAr} — ${sourceAudio.origin === 'recorded' ? 'تسجيل مباشر' : sourceAudio.name}`,
        mode: 'sts',
        voicePresetId: preset.id,
        voicePresetName: preset.nameAr,
        durationSec: outputDuration,
        mimeType: outputBlob.type || 'audio/wav',
        sizeBytes: outputBlob.size,
        blob: outputBlob,
        createdAt: Date.now(),
      };

      await onClipSaved(clip);
      setConvertedClip(clip);
      onToast(
        'success',
        useColab
          ? 'تم تحويل الصوت عبر خادم Colab وحفظه في المكتبة.'
          : 'تمت معالجة الصوت محلياً وحفظه في المكتبة بنجاح!'
      );
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : 'تعذر تحويل الصوت. يرجى المحاولة مجدداً.',
        retryAction: () => {
          void handleConvert();
        },
      });
    } finally {
      setIsConverting(false);
    }
  };

  return (
    <section aria-label="تحويل الصوت" className="space-y-4">
      {error && (
        <ErrorBanner
          message={error.message}
          onRetry={error.retryAction}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Recorder & Upload Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-800/60">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              تسجيل أو رفع الصوت
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              سجّل بصوتك مباشرة أو ارفع ملف WAV / MP3 / M4A
            </p>
          </div>
          {isRecording && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-1 text-xs font-bold text-red-600 dark:text-red-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              <span className="tabular-nums" dir="ltr">
                {formatDuration(elapsedSec)}
              </span>
            </span>
          )}
        </div>

        {/* Live Waveform Visualizer */}
        <div className="mb-4 flex h-24 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100/80 px-3 dark:border-slate-700/80 dark:bg-[#0F172A]/80">
          {isRecording ? (
            <canvas
              ref={canvasRef}
              width={320}
              height={76}
              className="h-[76px] w-full"
              aria-label="مؤشر الموجة الصوتية المباشر"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-center text-slate-400 dark:text-slate-500">
              <AudioLines className="h-7 w-7 text-emerald-500/70" aria-hidden="true" />
              <span className="text-xs font-semibold">
                {sourceAudio
                  ? 'الصوت جاهز للمعاينة والتحويل'
                  : 'اضغط على زر التسجيل لبدء التقاط الموجة الصوتية'}
              </span>
            </div>
          )}
        </div>

        {/* Action Buttons (44px+ touch targets) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isConverting}
            className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-bold text-white shadow-sm transition active:scale-95 disabled:opacity-50 ${
              isRecording
                ? 'bg-red-600 shadow-red-500/30 hover:bg-red-700'
                : 'bg-emerald-500 shadow-emerald-500/30 hover:bg-emerald-600'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>إيقاف التسجيل</span>
              </>
            ) : (
              <>
                <Mic className="h-5 w-5" aria-hidden="true" />
                <span>تسجيل مباشر</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isRecording || isConverting}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800 transition active:scale-95 hover:border-amber-500/60 hover:bg-amber-500/5 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100"
          >
            <Upload className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <span>رفع ملف صوتي</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".wav,.mp3,.m4a,audio/wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>
      </div>

      {/* Source Audio Preview (Populated vs Empty State) */}
      {sourceAudio ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              معاينة الصوت الأصلي ({formatFileSize(sourceAudio.blob.size)})
            </span>
            <button
              type="button"
              onClick={() => {
                setSourceAudio(null);
                setConvertedClip(null);
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-red-600 hover:bg-red-500/10 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مسح</span>
            </button>
          </div>
          <AudioPlayerCard
            blob={sourceAudio.blob}
            durationSec={sourceAudio.durationSec}
            title={sourceAudio.name}
            badge={sourceAudio.origin === 'recorded' ? 'تسجيل ميكروفون' : 'ملف محلي'}
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-100/50 p-4 text-center dark:border-slate-700 dark:bg-slate-800/30">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            لا يوجد صوت محمّل حالياً. ابدأ بالتسجيل المباشر أو اختر ملفاً من جهازك للمعاينة.
          </p>
        </div>
      )}

      {/* Voice Preset Selection */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-800/60">
        <VoicePresetSelector
          selectedId={selectedPresetId}
          onSelect={setSelectedPresetId}
        />

        <button
          type="button"
          onClick={handleConvert}
          disabled={!sourceAudio || isRecording || isConverting}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-emerald-500 to-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-md shadow-emerald-500/25 transition active:scale-[0.99] hover:from-emerald-600 hover:to-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {isConverting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>جاري تحويل الصوت...</span>
            </>
          ) : (
            <>
              <Wand2 className="h-5 w-5" aria-hidden="true" />
              <span>تحويل الصوت وحفظه في المكتبة</span>
            </>
          )}
        </button>
      </div>

      {/* Latest Converted Output Preview */}
      {convertedClip && (
        <div className="space-y-2">
          <h3 className="px-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            النتيجة المحوّلة (تم الحفظ في المكتبة)
          </h3>
          <AudioPlayerCard
            blob={convertedClip.blob}
            durationSec={convertedClip.durationSec}
            title={convertedClip.title}
            subtitle={`الحجم: ${formatFileSize(convertedClip.sizeBytes)}`}
            badge="جاهز"
            onDownload={() => {
              void saveAudioToDevice(convertedClip)
                .then((res) =>
                  onToast(
                    'success',
                    res.method === 'capacitor-filesystem'
                      ? `تم حفظ الملف في الهاتف (${res.filename}).`
                      : `بدأ تحميل الملف الصوتي (${res.filename}).`
                  )
                )
                .catch((err) =>
                  onToast(
                    'error',
                    err instanceof Error ? err.message : 'تعذر حفظ الملف في الهاتف.'
                  )
                );
            }}
          />
        </div>
      )}
    </section>
  );
}
