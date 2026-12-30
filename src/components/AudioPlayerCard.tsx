import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Trash2 } from 'lucide-react';
import { formatDuration } from '../lib/audio';

interface AudioPlayerCardProps {
  blob: Blob;
  durationSec?: number;
  title?: string;
  subtitle?: string;
  badge?: string;
  onDownload?: () => void;
  onDelete?: () => void;
}

export function AudioPlayerCard({
  blob,
  durationSec = 0,
  title,
  subtitle,
  badge,
  onDownload,
  onDelete,
}: AudioPlayerCardProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSec);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setObjectUrl(url);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(durationSec);
    setPlaybackError(null);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [blob, durationSec]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    setPlaybackError(null);
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setPlaybackError('تعذر تشغيل هذا المقطع الصوتي في المتصفح.');
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    const audio = audioRef.current;
    if (audio && Number.isFinite(nextTime)) {
      audio.currentTime = nextTime;
      setCurrentTime(nextTime);
    }
  };

  const effectiveDuration =
    Number.isFinite(duration) && duration > 0 ? duration : Math.max(durationSec, 1);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700/80 dark:bg-slate-800/80">
      <audio
        ref={audioRef}
        src={objectUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setIsPlaying(false)}
      />

      {(title || badge) && (
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {title && (
              <h4 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {title}
              </h4>
            )}
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {badge && (
            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {badge}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlayback}
          aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الصوت'}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm shadow-emerald-500/30 transition active:scale-95 hover:bg-emerald-600"
        >
          {isPlaying ? (
            <Pause className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <input
            type="range"
            min={0}
            max={effectiveDuration}
            step={0.05}
            value={Math.min(currentTime, effectiveDuration)}
            onChange={handleSeek}
            aria-label="شريط تقدم الصوت"
            dir="ltr"
            className="sawt-slider w-full"
          />
          <div className="-mt-2 flex items-center justify-between text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400" dir="ltr">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            aria-label="حذف المقطع الصوتي"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition active:scale-95 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {onDownload && (
        <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-700/60">
          <button
            type="button"
            onClick={onDownload}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 transition active:scale-[0.99] hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>احفظ في الهاتف</span>
          </button>
        </div>
      )}

      {playbackError && (
        <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
          {playbackError}
        </p>
      )}
    </div>
  );
}
