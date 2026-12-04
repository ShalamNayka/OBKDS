import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Captions, Maximize2, PlayCircle } from 'lucide-react';
import { captionsToVtt } from '@/video/script';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n/I18nContext';

/** The rendered video (created with `npm run video:render`). */
export const EXPLAINER_MP4 = '/video/obkds-explainer.mp4';
export const EXPLAINER_POSTER = '/video/obkds-explainer-poster.jpg';

const ExplainerPlayer = lazy(() => import('@/video/ExplainerPlayer'));

function PlayerFallback() {
  const t = useT();
  return (
    <div className="flex aspect-video w-full items-center justify-center bg-slate-900 text-slate-400">
      <PlayCircle className="h-12 w-12 animate-pulse" aria-hidden />
      <span className="sr-only">{t('Loading video…')}</span>
    </div>
  );
}

/** Captions file for the MP4, built from script.ts (the same text the video uses). */
function useVttUrl(): string | undefined {
  const url = useMemo(() => {
    if (typeof URL.createObjectURL !== 'function') return undefined;
    return URL.createObjectURL(new Blob([captionsToVtt()], { type: 'text/vtt' }));
  }, []);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return url;
}

/**
 * Production: plays the rendered MP4 (fast, works everywhere), captions via a WebVTT track.
 * Development: plays the live Remotion composition, so edits to the scenes show instantly.
 * If the MP4 has not been rendered yet, production also falls back to the live player.
 */
function ExplainerVideo({ captions }: { captions: boolean }) {
  const [mp4Missing, setMp4Missing] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const vttUrl = useVttUrl();
  const t = useT();

  useEffect(() => {
    const track = videoRef.current?.textTracks[0];
    if (track) track.mode = captions ? 'showing' : 'hidden';
  }, [captions, vttUrl, mp4Missing]);

  if (import.meta.env.PROD && !mp4Missing) {
    return (
      <video
        ref={videoRef}
        className="aspect-video w-full bg-slate-900"
        controls
        playsInline
        preload="metadata"
        poster={EXPLAINER_POSTER}
        onError={() => setMp4Missing(true)}
        aria-label={t('How OBKDS works - explainer video')}
      >
        <source src={EXPLAINER_MP4} type="video/mp4" onError={() => setMp4Missing(true)} />
        {vttUrl && <track kind="captions" srcLang="en" label="English" src={vttUrl} />}
      </video>
    );
  }
  return (
    <Suspense fallback={<PlayerFallback />}>
      <ExplainerPlayer showCaptions={captions} />
    </Suspense>
  );
}

/** "How OBKDS Works" - dark rounded card with a compact explainer video (full size in full screen). */
export function HowObkdsWorksSection() {
  const [captions, setCaptions] = useState(false);
  const t = useT();
  return (
    <section className="container-page py-16" aria-labelledby="how-obkds-works">
      <div className="theme-fixed relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-10 shadow-lift sm:px-10 lg:px-12">
        <div className="hero-grid pointer-events-none absolute inset-0 opacity-20" aria-hidden />
        <div className="pointer-events-none absolute -top-32 left-1/4 h-64 w-[30rem] rounded-full bg-brand-600/30 blur-3xl" aria-hidden />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,30rem)] lg:gap-12">
          <div>
            <h2 id="how-obkds-works" className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {t('How OBKDS Works')}
            </h2>
            <p className="mt-3 max-w-xl text-base text-slate-300 sm:text-lg">
              {t('See how OBKDS finds outdated and conflicting knowledge across your documents in minutes.')}
            </p>
            <Link
              to="/features"
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {t('Browse more')} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mx-auto w-full max-w-md lg:max-w-none">
            <div className="overflow-hidden rounded-2xl ring-1 ring-white/10">
              <ExplainerVideo captions={captions} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Maximize2 className="h-3.5 w-3.5" aria-hidden /> 1:50 · {t('use full screen for the best view')}
              </span>
              <button
                type="button"
                onClick={() => setCaptions((c) => !c)}
                aria-pressed={captions}
                title={captions ? t('Hide captions') : t('Show captions')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold ring-1 ring-inset transition-colors',
                  captions ? 'bg-brand-600 text-white ring-brand-600' : 'text-slate-300 ring-white/20 hover:bg-white/10',
                )}
              >
                <Captions className="h-4 w-4" aria-hidden /> CC {captions ? t('on') : t('off')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
