import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { PromoSlide } from '../types.ts';

interface PromoBannerProps {
  promoSlides?: PromoSlide[];
  onSlideLink?: (link: string) => void;
}

const PROMO_VIDEO_SRC = '/assets/aistudio/Genie_Bazar_promo_script_32b4ba02_27161e07.mp4';

export function PromoBanner(_props: PromoBannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const userPausedRef = useRef(false);
  const mutedRef = useRef(false);

  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const tryPlayUnmuted = async () => {
      if (userPausedRef.current) return;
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

    tryPlayUnmuted();

    const onFirstInteraction = () => {
      if (userPausedRef.current || !video.paused) return;
      video.muted = mutedRef.current;
      video
        .play()
        .then(() => {
          setIsPlaying(true);
          setNeedsGesture(false);
        })
        .catch(() => {
          // Wait for explicit click on Play button if browser still blocks
        });
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true });

    return () => {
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
      aria-label="Promotional Video Banner"
      className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pb-10"
    >
      <div
        onClick={() => handleTogglePlay()}
        className="relative w-full aspect-video max-h-[520px] rounded-xl overflow-hidden bg-[#003B24] border border-[#003B24]/15 shadow-sm cursor-pointer group"
      >
        <video
          ref={videoRef}
          src={PROMO_VIDEO_SRC}
          autoPlay
          loop
          playsInline
          preload="auto"
          muted={isMuted}
          onPlay={() => {
            setIsPlaying(true);
            setNeedsGesture(false);
          }}
          onPause={() => setIsPlaying(false)}
          className="w-full h-full object-contain bg-[#003B24] block"
        />

        {/* Center Play Prompt if browser blocked unmuted autoplay before first interaction */}
        {!isPlaying && needsGesture ? (
          <div className="absolute inset-0 bg-[#003B24]/45 flex items-center justify-center p-4">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-[#FFD43B] text-[#003B24] font-display font-bold text-sm sm:text-base shadow-lg hover:bg-white transition-colors cursor-pointer touch-manipulation"
              aria-label="Play promotional video with sound"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              <span>Play Video</span>
            </button>
          </div>
        ) : null}

        {/* Bottom-Right Controls: Play/Pause & Mute/Unmute (Unmuted by default) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 flex items-center gap-2"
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
    </section>
  );
}
