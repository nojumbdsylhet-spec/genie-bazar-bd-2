import { Megaphone, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { buildShareUrl } from '../lib/share.ts';
import { ShareModalTrigger } from './UniversalShare.tsx';

const ADVERTISEMENT_VIDEO_SRC =
  '/assets/aistudio/Genie_Bazar_promo_script_32b4rrba02__1__f78dad15.mp4';

export function PromoVideoSection() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const userPausedRef = useRef(false);
  const mutedRef = useRef(false);
  const isInViewRef = useRef(false);

  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const tryPlayWhenVisible = async () => {
      if (userPausedRef.current || !isInViewRef.current) return;
      try {
        video.muted = mutedRef.current;
        await video.play();
        setIsPlaying(true);
        setNeedsGesture(false);
      } catch {
        setIsPlaying(false);
        setNeedsGesture(true);
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isInViewRef.current = entry.isIntersecting;
              if (entry.isIntersecting) {
                tryPlayWhenVisible();
              } else if (!video.paused) {
                video.pause();
                setIsPlaying(false);
              }
            },
            { threshold: 0.25 }
          )
        : null;

    observer?.observe(video);

    const onFirstInteraction = () => {
      if (userPausedRef.current || !isInViewRef.current || !video.paused) return;
      tryPlayWhenVisible();
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
    };
  }, []);

  const handleTogglePlay = async (e?: MouseEvent) => {
    e?.stopPropagation();
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      userPausedRef.current = false;
      video.muted = mutedRef.current;
      try {
        await video.play();
        setIsPlaying(true);
        setNeedsGesture(false);
      } catch {
        setNeedsGesture(true);
      }
    } else {
      userPausedRef.current = true;
      video.pause();
      setIsPlaying(false);
    }
  };

  const handleToggleMute = (e: MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  return (
    <section
      id="advertisement-video-tab"
      aria-label="Advertisement Video"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-14"
    >
      <div className="bg-white border border-[#003B24]/12 rounded-2xl overflow-hidden shadow-sm">
        {/* Separate Advertisement Tab Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 border-b border-[#003B24]/10 bg-[#EAF7E8]/45">
          <div className="flex items-center gap-2" role="tablist" aria-label="Advertisement section">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              className="inline-flex items-center gap-2 py-3.5 px-1 border-b-2 border-[#008A2E] text-sm sm:text-base font-display font-bold text-[#003B24]"
            >
              <Megaphone className="w-4 h-4 sm:w-5 sm:h-5 text-[#008A2E]" aria-hidden="true" />
              <span>Advertisement</span>
            </button>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline text-xs font-medium text-[#003B24]/60">
              Featured Video Ad
            </span>
            <ShareModalTrigger
              url={buildShareUrl({ section: 'advertisement-video-tab' })}
              title="GENIE BAZAR Featured Advertisement Video"
              text="GENIE BAZAR-এর প্রমো ভিডিওটি দেখুন সরাসরি আমাদের ওয়েবসাইটে:"
              label="Share"
              modalTag="ভিডিও শেয়ার করুন"
              variant="outline"
              size="xs"
              ariaLabel="Share GENIE BAZAR advertisement video"
            />
          </div>
        </div>

        {/* Clean Video Player (no banner overlay) */}
        <div className="p-3 sm:p-5 bg-white">
          <div
            onClick={() => handleTogglePlay()}
            className="relative w-full aspect-video max-h-[520px] rounded-xl overflow-hidden bg-[#003B24] border border-[#003B24]/15 cursor-pointer group"
          >
            <video
              ref={videoRef}
              src={ADVERTISEMENT_VIDEO_SRC}
              loop
              playsInline
              preload="metadata"
              muted={isMuted}
              onPlay={() => {
                setIsPlaying(true);
                setNeedsGesture(false);
              }}
              onPause={() => setIsPlaying(false)}
              className="w-full h-full object-contain bg-[#003B24] block"
            />

            {!isPlaying && needsGesture ? (
              <div className="absolute inset-0 bg-[#003B24]/45 flex items-center justify-center p-4">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-[#FFD43B] text-[#003B24] font-display font-bold text-sm sm:text-base shadow-lg hover:bg-white transition-colors cursor-pointer touch-manipulation"
                  aria-label="Play advertisement video"
                >
                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                  <span>Play Video</span>
                </button>
              </div>
            ) : null}

            {/* Video Playback & Sound Controls Only */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-2.5 right-3 sm:bottom-4 sm:right-4 z-20 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#003B24]/85 text-white border border-white/20 hover:bg-[#008A2E] transition-colors cursor-pointer touch-manipulation"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                className={`inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 rounded-full border text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                  isMuted
                    ? 'bg-[#003B24]/85 text-white/85 border-white/20 hover:bg-[#003B24]'
                    : 'bg-[#FFD43B] text-[#003B24] border-[#FFD43B] hover:bg-white'
                }`}
              >
                {isMuted ? (
                  <>
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Muted</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Sound On</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
