import { Loader2, Pause, Play, Square, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface NewsVoicePlayerProps {
  articleId: string;
  headline: string;
  bodyText: string;
  compact?: boolean;
}

type VoiceState = 'idle' | 'loading' | 'playing' | 'paused';

// Shared module-level coordinator so starting a new article immediately stops the previous one
let activeStopCallback: (() => void) | null = null;
let activeArticleId: string | null = null;

function scoreBengaliFemaleVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  let score = 0;

  if (lang.startsWith('bn-bd') || lang === 'bn_bd') score += 100;
  else if (lang.startsWith('bn-in') || lang === 'bn_in') score += 85;
  else if (lang.startsWith('bn')) score += 75;
  else if (/bangla|bengali/.test(name)) score += 65;

  if (
    /female|woman|nabanita|tanisha|nushrat|sadia|tanushree|swara|priya|kalpana|neerja|heera|zira|samantha|aria|jenny|sonia|natasha|google বাংলা/.test(
      name
    )
  ) {
    score += 40;
  }
  if (/\bmale\b|pradeep|bashkar|david|mark|george|rishi|daniel|richard|alex/.test(name)) {
    score -= 60;
  }
  return score;
}

function splitTextIntoSpeechChunks(headline: string, bodyText: string): string[] {
  const combined = [headline.trim(), bodyText.trim()]
    .filter((part, idx, arr) => part && (idx === 0 || part !== arr[0]))
    .join('। ');

  const cleaned = combined
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const rawSentences = cleaned
    .split(/(?<=[।.?!])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  const MAX_CHUNK = 160;

  for (const sentence of rawSentences) {
    if (sentence.length <= MAX_CHUNK) {
      chunks.push(sentence);
      continue;
    }
    const clauses = sentence.split(/(?<=[,;:])\s+/);
    let current = '';
    for (const clause of clauses) {
      if ((current + ' ' + clause).trim().length <= MAX_CHUNK) {
        current = current ? `${current} ${clause}` : clause;
        continue;
      }
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      if (clause.length <= MAX_CHUNK) {
        current = clause;
        continue;
      }
      const words = clause.split(/\s+/);
      for (const word of words) {
        if ((current + ' ' + word).trim().length > MAX_CHUNK && current) {
          chunks.push(current.trim());
          current = word;
        } else {
          current = current ? `${current} ${word}` : word;
        }
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }

  return chunks;
}

function isPredominantlyEnglish(text: string): boolean {
  const bnChars = (text.match(/[\u0980-\u09FF]/g) || []).length;
  const enChars = (text.match(/[a-zA-Z]/g) || []).length;
  return enChars > 0 && enChars > bnChars * 2;
}

function buildTtsUrl(text: string): string {
  const lang = isPredominantlyEnglish(text) ? 'en' : 'bn';
  return `/api/features/news/tts?lang=${lang}&text=${encodeURIComponent(text)}`;
}

function hasSpeechSynthesisSupport(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function NewsVoicePlayer({
  articleId,
  headline,
  bodyText,
  compact = false,
}: NewsVoicePlayerProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [chunkIndex, setChunkIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const sessionTokenRef = useRef(0);
  const modeRef = useRef<'audio' | 'speech'>('audio');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const isPausedRef = useRef(false);
  const chunksRef = useRef<string[]>([]);

  const chunks = useMemo(
    () => splitTextIntoSpeechChunks(headline, bodyText),
    [headline, bodyText]
  );
  chunksRef.current = chunks;

  const cleanupAudioElements = useCallback(() => {
    if (audioRef.current) {
      const a = audioRef.current;
      audioRef.current = null;
      a.onended = null;
      a.onerror = null;
      a.onplaying = null;
      a.onwaiting = null;
      try {
        a.pause();
        a.removeAttribute('src');
        a.load();
      } catch {
        // ignore audio cleanup errors
      }
    }
    if (preloadRef.current) {
      const p = preloadRef.current;
      preloadRef.current = null;
      try {
        p.pause();
        p.removeAttribute('src');
        p.load();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopSpeaking = useCallback(
    (clearGlobal = true) => {
      sessionTokenRef.current += 1;
      isPausedRef.current = false;
      cleanupAudioElements();
      if (hasSpeechSynthesisSupport()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      setVoiceState('idle');
      setChunkIndex(0);
      if (clearGlobal && activeArticleId === articleId) {
        activeArticleId = null;
        activeStopCallback = null;
      }
    },
    [articleId, cleanupAudioElements]
  );

  // Stop speech cleanly if component unmounts
  useEffect(() => {
    return () => {
      if (activeArticleId === articleId) {
        stopSpeaking(true);
      }
    };
  }, [articleId, stopSpeaking]);

  const speakChunkViaWebSpeech = useCallback(
    (idx: number, token: number) => {
      if (token !== sessionTokenRef.current) return;
      if (!hasSpeechSynthesisSupport()) {
        stopSpeaking(true);
        setErrorMsg('অডিও চালু করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
        return;
      }
      const list = chunksRef.current;
      if (idx >= list.length) {
        stopSpeaking(true);
        return;
      }

      modeRef.current = 'speech';
      const text = list[idx];
      const voices = window.speechSynthesis.getVoices() || [];
      const bnBest = [...voices]
        .map((v) => ({ v, s: scoreBengaliFemaleVoice(v) }))
        .filter((x) => x.s > 30)
        .sort((a, b) => b.s - a.s)[0]?.v;

      const utter = new SpeechSynthesisUtterance(text);
      if (bnBest && !isPredominantlyEnglish(text)) {
        utter.voice = bnBest;
        utter.lang = bnBest.lang || 'bn-BD';
      } else {
        utter.lang = isPredominantlyEnglish(text) ? 'en-US' : 'bn-BD';
        utter.pitch = 1.06;
      }
      utter.rate = 0.96;

      setChunkIndex(idx);
      setVoiceState('playing');

      utter.onend = () => {
        if (token !== sessionTokenRef.current || isPausedRef.current) return;
        speakChunkViaWebSpeech(idx + 1, token);
      };
      utter.onerror = (event) => {
        if (token !== sessionTokenRef.current) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        speakChunkViaWebSpeech(idx + 1, token);
      };

      window.speechSynthesis.speak(utter);
    },
    [stopSpeaking]
  );

  const playChunkViaAudio = useCallback(
    (idx: number, token: number) => {
      if (token !== sessionTokenRef.current) return;
      const list = chunksRef.current;
      if (idx >= list.length) {
        stopSpeaking(true);
        return;
      }

      modeRef.current = 'audio';
      setChunkIndex(idx);

      // Reuse preloaded audio element if it matches this chunk for gapless transitions
      const nextUrl = buildTtsUrl(list[idx]);
      let audio: HTMLAudioElement;
      if (preloadRef.current && preloadRef.current.dataset.chunkUrl === nextUrl) {
        audio = preloadRef.current;
        preloadRef.current = null;
      } else {
        if (preloadRef.current) {
          preloadRef.current.removeAttribute('src');
          preloadRef.current = null;
        }
        audio = new Audio(nextUrl);
        audio.dataset.chunkUrl = nextUrl;
      }

      if (audioRef.current) {
        const old = audioRef.current;
        old.onended = null;
        old.onerror = null;
        old.onplaying = null;
        try {
          old.pause();
        } catch {
          // ignore
        }
      }

      audio.preload = 'auto';
      audioRef.current = audio;

      // Preload following sentence in the background for smooth reading
      if (idx + 1 < list.length) {
        const upcomingUrl = buildTtsUrl(list[idx + 1]);
        const pre = new Audio();
        pre.preload = 'auto';
        pre.src = upcomingUrl;
        pre.dataset.chunkUrl = upcomingUrl;
        preloadRef.current = pre;
      }

      audio.onplaying = () => {
        if (token !== sessionTokenRef.current || isPausedRef.current) return;
        setVoiceState('playing');
      };

      audio.onended = () => {
        if (token !== sessionTokenRef.current || isPausedRef.current) return;
        playChunkViaAudio(idx + 1, token);
      };

      audio.onerror = () => {
        if (token !== sessionTokenRef.current || isPausedRef.current) return;
        if (hasSpeechSynthesisSupport()) {
          speakChunkViaWebSpeech(idx, token);
        } else {
          stopSpeaking(true);
          setErrorMsg('অডিও লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
        }
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (token !== sessionTokenRef.current || isPausedRef.current) return;
          const name = (err as { name?: string } | null)?.name || '';
          if (name === 'AbortError') return;
          if (hasSpeechSynthesisSupport()) {
            speakChunkViaWebSpeech(idx, token);
          } else {
            stopSpeaking(true);
            setErrorMsg('অডিও প্লে করা যায়নি। আবার "পড়ে শোনাও" বাটনে চাপ দিন।');
          }
        });
      }
    },
    [speakChunkViaWebSpeech, stopSpeaking]
  );

  const handleStart = useCallback(() => {
    setErrorMsg('');
    if (chunksRef.current.length === 0) return;

    // Immediately stop any other article currently playing
    if (activeStopCallback && activeArticleId !== articleId) {
      activeStopCallback();
    }

    cleanupAudioElements();
    if (hasSpeechSynthesisSupport()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    sessionTokenRef.current += 1;
    const token = sessionTokenRef.current;
    isPausedRef.current = false;

    activeArticleId = articleId;
    activeStopCallback = () => stopSpeaking(true);

    setVoiceState('loading');
    setChunkIndex(0);
    playChunkViaAudio(0, token);
  }, [articleId, cleanupAudioElements, playChunkViaAudio, stopSpeaking]);

  const handlePause = useCallback(() => {
    isPausedRef.current = true;
    if (modeRef.current === 'audio' && audioRef.current) {
      try {
        audioRef.current.pause();
        setVoiceState('paused');
        return;
      } catch {
        stopSpeaking(true);
        return;
      }
    }
    if (hasSpeechSynthesisSupport()) {
      try {
        window.speechSynthesis.pause();
        setVoiceState('paused');
      } catch {
        stopSpeaking(true);
      }
    }
  }, [stopSpeaking]);

  const handleResume = useCallback(() => {
    isPausedRef.current = false;
    if (modeRef.current === 'audio' && audioRef.current) {
      setVoiceState('playing');
      const p = audioRef.current.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          const token = ++sessionTokenRef.current;
          playChunkViaAudio(chunkIndex, token);
        });
      }
      return;
    }
    if (hasSpeechSynthesisSupport()) {
      try {
        window.speechSynthesis.resume();
        setVoiceState('playing');
        if (!window.speechSynthesis.speaking && chunksRef.current[chunkIndex]) {
          const token = ++sessionTokenRef.current;
          speakChunkViaWebSpeech(chunkIndex, token);
        }
      } catch {
        handleStart();
      }
    }
  }, [chunkIndex, handleStart, playChunkViaAudio, speakChunkViaWebSpeech]);

  return (
    <div
      className={compact ? 'space-y-1.5' : 'space-y-2'}
      onClick={(e) => e.stopPropagation()}
    >
      {voiceState === 'idle' ? (
        <button
          type="button"
          onClick={handleStart}
          className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-colors cursor-pointer touch-manipulation ${
            compact
              ? 'w-full px-3 py-2 text-xs bg-[#EAF7E8] text-[#003B24] border border-[#008A2E]/30 hover:bg-[#008A2E] hover:text-white'
              : 'w-full sm:w-auto px-4 py-2.5 text-sm bg-[#008A2E] text-white hover:bg-[#003B24] shadow-sm'
          }`}
          aria-label={`পড়ে শোনাও: ${headline}`}
        >
          <Volume2 className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} aria-hidden="true" />
          <span>পড়ে শোনাও</span>
        </button>
      ) : (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
            voiceState === 'paused'
              ? 'bg-[#FFD43B]/20 border-[#D9A700]/45 text-[#003B24]'
              : 'bg-[#EAF7E8] border-[#008A2E]/45 text-[#003B24]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {voiceState === 'loading' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#008A2E] shrink-0" aria-hidden="true" />
            ) : (
              <span className="flex items-end gap-0.5 h-3.5 shrink-0" aria-hidden="true">
                <span
                  className={`w-0.5 rounded-full bg-[#008A2E] ${
                    voiceState === 'playing' ? 'h-3 animate-pulse' : 'h-1.5'
                  }`}
                />
                <span
                  className={`w-0.5 rounded-full bg-[#008A2E] ${
                    voiceState === 'playing' ? 'h-3.5 animate-pulse' : 'h-2'
                  }`}
                />
                <span
                  className={`w-0.5 rounded-full bg-[#008A2E] ${
                    voiceState === 'playing' ? 'h-2 animate-pulse' : 'h-1'
                  }`}
                />
              </span>
            )}
            <span className="text-[11px] font-bold truncate">
              {voiceState === 'loading'
                ? 'লোড হচ্ছে...'
                : voiceState === 'playing'
                ? 'পড়া হচ্ছে...'
                : 'বিরতিতে'}
              {chunks.length > 1 ? ` (${chunkIndex + 1}/${chunks.length})` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {voiceState === 'playing' || voiceState === 'loading' ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#003B24]/20 text-[11px] font-semibold text-[#003B24] hover:bg-[#003B24] hover:text-white cursor-pointer touch-manipulation"
                aria-label="Pause reading"
              >
                <Pause className="w-3 h-3" aria-hidden="true" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#008A2E] text-[11px] font-semibold text-white hover:bg-[#003B24] cursor-pointer touch-manipulation"
                aria-label="Resume reading"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Resume</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => stopSpeaking(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700 hover:bg-red-600 hover:text-white cursor-pointer touch-manipulation"
              aria-label="Stop reading"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          </div>
        </div>
      )}

      {errorMsg ? (
        <p className="text-[11px] text-red-700">{errorMsg}</p>
      ) : null}
    </div>
  );
}
