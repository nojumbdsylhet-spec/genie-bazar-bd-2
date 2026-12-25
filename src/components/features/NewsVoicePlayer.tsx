import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface NewsVoicePlayerProps {
  articleId: string;
  headline: string;
  bodyText: string;
  compact?: boolean;
}

type VoiceState = 'idle' | 'playing' | 'paused';

// Shared module-level coordinator so starting a new article immediately stops the previous one
let activeStopCallback: (() => void) | null = null;
let activeArticleId: string | null = null;

function scoreBengaliFemaleVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  let score = 0;

  // Prefer Bangladeshi Bengali, then Indian Bengali, then any Bengali voice
  if (lang.startsWith('bn-bd') || lang === 'bn_bd') score += 100;
  else if (lang.startsWith('bn-in') || lang === 'bn_in') score += 85;
  else if (lang.startsWith('bn')) score += 75;
  else if (/bangla|bengali/.test(name)) score += 65;

  // Strongly prefer natural female voices
  if (
    /female|woman|nabanita|tanisha|nushrat|sadia|tanushree|swara|priya|kalpana|neerja|heera|bashkar-?no|zira|samantha|aria|jenny|sonia|natasha|google বাংলা/.test(
      name
    )
  ) {
    score += 40;
  }

  // Penalize explicitly male voices
  if (/\bmale\b|pradeep|bashkar|david|mark|george|rishi|daniel|richard|alex/.test(name)) {
    score -= 60;
  }

  // Mild preference for higher quality cloud/natural voices
  if (/natural|neural|google|microsoft/.test(name)) score += 10;

  return score;
}

function scoreEnglishFemaleVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase();
  const name = (voice.name || '').toLowerCase();
  let score = 0;
  if (lang.startsWith('en-gb') || lang.startsWith('en-us') || lang.startsWith('en-in')) score += 50;
  else if (lang.startsWith('en')) score += 40;
  if (/female|samantha|aria|jenny|neerja|zira|sonia|karen|moira|google uk english female|google us english/.test(name)) {
    score += 40;
  }
  if (/\bmale\b|david|mark|george|daniel|alex|fred|google uk english male/.test(name)) {
    score -= 50;
  }
  return score;
}

function pickBestVoices(): {
  bnVoice: SpeechSynthesisVoice | null;
  enVoice: SpeechSynthesisVoice | null;
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { bnVoice: null, enVoice: null };
  }
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return { bnVoice: null, enVoice: null };

  const bnSorted = [...voices]
    .map((v) => ({ v, s: scoreBengaliFemaleVoice(v) }))
    .filter((item) => item.s > 30)
    .sort((a, b) => b.s - a.s);

  const enSorted = [...voices]
    .map((v) => ({ v, s: scoreEnglishFemaleVoice(v) }))
    .filter((item) => item.s > 30)
    .sort((a, b) => b.s - a.s);

  return {
    bnVoice: bnSorted[0]?.v || null,
    enVoice: enSorted[0]?.v || null,
  };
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

  // Split by Bengali Dari (।), periods, exclamation/question marks, or newlines
  const rawSentences = cleaned
    .split(/(?<=[।.?!])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  const MAX_CHUNK = 180;

  for (const sentence of rawSentences) {
    if (sentence.length <= MAX_CHUNK) {
      chunks.push(sentence);
      continue;
    }
    // Break overly long sentences cleanly at commas or spaces (avoids Chrome 15s cutoff)
    const words = sentence.split(/\s+/);
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length > MAX_CHUNK && current) {
        chunks.push(current.trim());
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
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

export function NewsVoicePlayer({
  articleId,
  headline,
  bodyText,
  compact = false,
}: NewsVoicePlayerProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [chunkIndex, setChunkIndex] = useState(0);
  const [unsupportedMsg, setUnsupportedMsg] = useState('');

  const sessionTokenRef = useRef(0);
  const isPausedRef = useRef(false);
  const chunksRef = useRef<string[]>([]);

  const chunks = useMemo(
    () => splitTextIntoSpeechChunks(headline, bodyText),
    [headline, bodyText]
  );
  chunksRef.current = chunks;

  const stopSpeaking = useCallback((clearGlobal = true) => {
    sessionTokenRef.current += 1;
    isPausedRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech cancel errors
      }
    }
    setVoiceState('idle');
    setChunkIndex(0);
    if (clearGlobal && activeArticleId === articleId) {
      activeArticleId = null;
      activeStopCallback = null;
    }
  }, [articleId]);

  // Stop speech cleanly if component unmounts
  useEffect(() => {
    return () => {
      if (activeArticleId === articleId) {
        stopSpeaking(true);
      }
    };
  }, [articleId, stopSpeaking]);

  // Pre-warm voices list on browsers that load voices asynchronously
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    const onVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, []);

  const speakChunk = useCallback(
    (idx: number, token: number) => {
      if (token !== sessionTokenRef.current) return;
      const list = chunksRef.current;
      if (idx >= list.length) {
        stopSpeaking(true);
        return;
      }

      const text = list[idx];
      const { bnVoice, enVoice } = pickBestVoices();
      const useEnglish = isPredominantlyEnglish(text);

      const utter = new SpeechSynthesisUtterance(text);
      if (useEnglish && enVoice) {
        utter.voice = enVoice;
        utter.lang = enVoice.lang || 'en-US';
      } else if (bnVoice) {
        utter.voice = bnVoice;
        utter.lang = bnVoice.lang || 'bn-BD';
      } else {
        utter.lang = useEnglish ? 'en-US' : 'bn-BD';
        // Slight higher pitch for a friendlier female tone if browser has only a generic default voice
        utter.pitch = 1.08;
      }
      utter.rate = 0.96;

      setChunkIndex(idx);

      utter.onend = () => {
        if (token !== sessionTokenRef.current || isPausedRef.current) return;
        speakChunk(idx + 1, token);
      };

      utter.onerror = (event) => {
        if (token !== sessionTokenRef.current) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        // Skip problematic chunk and keep reading remaining article
        speakChunk(idx + 1, token);
      };

      window.speechSynthesis.speak(utter);
    },
    [stopSpeaking]
  );

  const handleStart = useCallback(() => {
    setUnsupportedMsg('');
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setUnsupportedMsg('আপনার ব্রাউজারে ভয়েস রিডিং সাপোর্ট করছে না।');
      return;
    }
    if (chunksRef.current.length === 0) return;

    // Immediately stop any other article currently playing
    if (activeStopCallback && activeArticleId !== articleId) {
      activeStopCallback();
    }

    sessionTokenRef.current += 1;
    const token = sessionTokenRef.current;
    isPausedRef.current = false;

    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }

    activeArticleId = articleId;
    activeStopCallback = () => stopSpeaking(true);

    setVoiceState('playing');
    setChunkIndex(0);
    speakChunk(0, token);
  }, [articleId, speakChunk, stopSpeaking]);

  const handlePause = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      isPausedRef.current = true;
      window.speechSynthesis.pause();
      setVoiceState('paused');
    } catch {
      stopSpeaking(true);
    }
  }, [stopSpeaking]);

  const handleResume = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      isPausedRef.current = false;
      window.speechSynthesis.resume();
      setVoiceState('playing');
      // Safety fallback for mobile browsers where resume() stays silent after cancel/pause
      if (!window.speechSynthesis.speaking && chunksRef.current[chunkIndex]) {
        const token = ++sessionTokenRef.current;
        speakChunk(chunkIndex, token);
      }
    } catch {
      handleStart();
    }
  }, [chunkIndex, handleStart, speakChunk]);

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
            voiceState === 'playing'
              ? 'bg-[#EAF7E8] border-[#008A2E]/45 text-[#003B24]'
              : 'bg-[#FFD43B]/20 border-[#D9A700]/45 text-[#003B24]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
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
            <span className="text-[11px] font-bold truncate">
              {voiceState === 'playing' ? 'পড়া হচ্ছে...' : 'বিরতিতে'}
              {chunks.length > 1 ? ` (${chunkIndex + 1}/${chunks.length})` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {voiceState === 'playing' ? (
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

      {unsupportedMsg ? (
        <p className="text-[11px] text-red-700">{unsupportedMsg}</p>
      ) : null}
    </div>
  );
}
