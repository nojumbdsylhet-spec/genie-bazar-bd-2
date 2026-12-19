import { Shuffle, Sparkles, Trophy, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playMoveFx,
  playScoreFx,
  playWinFx,
} from '../../../lib/gameAudio.ts';

interface GameProps {
  muted: boolean;
  bestScore: number;
  locked?: boolean;
  onGameStart: () => void;
  onGameEnd: (score: number, durationSeconds: number, completed: boolean) => void;
}

const SKIN_TONES = ['#FFE0BD', '#F7C99B', '#E5A87A', '#C68642', '#8D5524'];
const HAIR_COLORS = ['#1E293B', '#7C2D12', '#F59E0B', '#EC4899', '#059669', '#6366F1'];

const HAIR_STYLES = [
  { id: 'twin', label: 'Twin Tails' },
  { id: 'waves', label: 'Long Waves' },
  { id: 'bob', label: 'Cute Bob' },
  { id: 'crown', label: 'Royal Buns' },
];

const EYES_STYLES = [
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'wink', label: 'Star Wink' },
  { id: 'dreamy', label: 'Dreamy' },
  { id: 'shades', label: 'Cool Shades' },
];

const OUTFITS = [
  { id: 'princess', label: 'Pink Princess', primary: '#EC4899', trim: '#FDE68A' },
  { id: 'lavender', label: 'Fairy Violet', primary: '#8B5CF6', trim: '#FBCFE8' },
  { id: 'street', label: 'Sunny Hoodie', primary: '#F59E0B', trim: '#312E81' },
  { id: 'sky', label: 'Sky Starlet', primary: '#0284C7', trim: '#FFFFFF' },
];

const PROPS = [
  { id: 'none', label: 'None' },
  { id: 'wings', label: 'Fairy Wings' },
  { id: 'tiara', label: 'Gold Tiara' },
  { id: 'lamp', label: 'Magic Lamp' },
  { id: 'bag', label: 'Chic Tote' },
];

const BACKDROPS = [
  { id: 'pastel', label: 'Blossom Studio', bg: 'from-pink-100 via-fuchsia-50 to-purple-100' },
  { id: 'palace', label: 'Royal Palace', bg: 'from-amber-100 via-yellow-50 to-rose-100' },
  { id: 'runway', label: 'Star Runway', bg: 'from-indigo-950 via-purple-900 to-pink-900' },
  { id: 'sunset', label: 'Sunset Beach', bg: 'from-orange-200 via-rose-100 to-sky-100' },
];

const CHALLENGES = [
  {
    prompt: 'Royal Fairy Gala: Try Royal Buns + Pink Princess + Gold Tiara + Royal Palace!',
    hairStyle: 'crown',
    outfit: 'princess',
    prop: 'tiara',
    backdrop: 'palace',
  },
  {
    prompt: 'Starlight Runway: Try Long Waves + Fairy Wings + Star Runway!',
    hairStyle: 'waves',
    outfit: 'sky',
    prop: 'wings',
    backdrop: 'runway',
  },
  {
    prompt: 'Chic Boutique Day: Try Twin Tails + Sunny Hoodie + Chic Tote!',
    hairStyle: 'twin',
    outfit: 'street',
    prop: 'bag',
    backdrop: 'pastel',
  },
];

export function VlinderDressUpGame({
  muted,
  bestScore,
  locked = false,
  onGameStart,
  onGameEnd,
}: GameProps) {
  const [skin, setSkin] = useState(SKIN_TONES[1]);
  const [hairStyle, setHairStyle] = useState('twin');
  const [hairColor, setHairColor] = useState(HAIR_COLORS[0]);
  const [eyes, setEyes] = useState('sparkle');
  const [outfitId, setOutfitId] = useState('princess');
  const [propId, setPropId] = useState('wings');
  const [backdropId, setBackdropId] = useState('pastel');
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [lastJudgeMsg, setLastJudgeMsg] = useState('');

  const startedRef = useRef(false);
  const startedAtRef = useRef(Date.now());
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const ensureStarted = useCallback(() => {
    if (!startedRef.current && !locked) {
      startedRef.current = true;
      startedAtRef.current = Date.now();
      onGameStart();
    }
  }, [locked, onGameStart]);

  useEffect(() => {
    ensureStarted();
  }, [ensureStarted]);

  const outfit = OUTFITS.find((o) => o.id === outfitId) || OUTFITS[0];
  const backdrop = BACKDROPS.find((b) => b.id === backdropId) || BACKDROPS[0];
  const challenge = CHALLENGES[challengeIdx % CHALLENGES.length];

  const handleRandomize = () => {
    ensureStarted();
    playMoveFx(mutedRef.current);
    setSkin(SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)]);
    setHairStyle(HAIR_STYLES[Math.floor(Math.random() * HAIR_STYLES.length)].id);
    setHairColor(HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)]);
    setEyes(EYES_STYLES[Math.floor(Math.random() * EYES_STYLES.length)].id);
    setOutfitId(OUTFITS[Math.floor(Math.random() * OUTFITS.length)].id);
    setPropId(PROPS[Math.floor(Math.random() * PROPS.length)].id);
    setBackdropId(BACKDROPS[Math.floor(Math.random() * BACKDROPS.length)].id);
    setLastJudgeMsg('');
  };

  const handleScoreLook = () => {
    ensureStarted();
    let matches = 0;
    if (hairStyle === challenge.hairStyle) matches++;
    if (outfitId === challenge.outfit) matches++;
    if (propId === challenge.prop) matches++;
    if (backdropId === challenge.backdrop) matches++;

    const gained = 120 + matches * 90;
    const nextScore = score + gained;
    setScore(nextScore);
    setLastJudgeMsg(
      matches >= 3
        ? `Perfect Runway Match! +${gained} pts!`
        : matches >= 1
        ? `Cute Styling! Matched ${matches}/4 theme items (+${gained} pts)`
        : `Creative Freestyle Look! +${gained} pts`
    );
    if (matches >= 2) playWinFx(mutedRef.current);
    else playScoreFx(mutedRef.current);

    setChallengeIdx((i) => i + 1);
    const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
    onGameEnd(nextScore, dur, true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#3C1447]/90 border border-pink-400/35 rounded-xl px-4 py-3 text-pink-50">
        <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
          <span>
            Style Points: <strong className="font-mono-num text-pink-300">{score}</strong>
          </span>
          <span className="text-pink-100/80">
            Best: <strong className="font-mono-num text-amber-300">{Math.max(bestScore, score)}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-pink-300/35 bg-purple-900/70 text-xs font-semibold text-pink-100 hover:bg-purple-800 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Randomize</span>
          </button>
          <button
            type="button"
            onClick={handleScoreLook}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-pink-400 to-fuchsia-400 text-[#2B1236] text-xs font-bold hover:brightness-110 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Score Runway Look</span>
          </button>
        </div>
      </div>

      {/* Challenge Prompt */}
      <div className="rounded-xl bg-gradient-to-r from-fuchsia-700 via-purple-700 to-pink-600 text-white px-4 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-3 shadow">
        <span className="inline-flex items-center gap-2">
          <Wand2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{challenge.prompt}</span>
        </span>
      </div>

      {lastJudgeMsg ? (
        <div className="rounded-xl bg-pink-500/20 border border-pink-400/40 px-4 py-2 text-xs font-bold text-pink-100 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-pink-300" />
          <span>{lastJudgeMsg}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
        {/* Avatar Stage */}
        <div
          className={`rounded-2xl border-2 border-pink-300/45 bg-gradient-to-br ${backdrop.bg} aspect-[4/5] flex items-center justify-center p-4 shadow-lg overflow-hidden`}
        >
          <svg viewBox="0 0 240 300" className="w-full h-full max-w-[290px]" aria-label="Vlinder Avatar Preview">
            {/* Fairy Wings behind body */}
            {propId === 'wings' ? (
              <g opacity="0.88">
                <ellipse cx="74" cy="160" rx="42" ry="26" transform="rotate(-22 74 160)" fill="#FBCFE8" stroke="#F472B6" strokeWidth="2.5" />
                <ellipse cx="166" cy="160" rx="42" ry="26" transform="rotate(22 166 160)" fill="#FBCFE8" stroke="#F472B6" strokeWidth="2.5" />
                <ellipse cx="82" cy="196" rx="28" ry="18" transform="rotate(15 82 196)" fill="#DDD6FE" stroke="#A78BFA" strokeWidth="2" />
                <ellipse cx="158" cy="196" rx="28" ry="18" transform="rotate(-15 158 196)" fill="#DDD6FE" stroke="#A78BFA" strokeWidth="2" />
              </g>
            ) : null}

            {/* Back Hair */}
            {hairStyle === 'waves' ? (
              <path d="M68 95 Q54 175 68 232 L172 232 Q186 175 172 95 Z" fill={hairColor} />
            ) : null}
            {hairStyle === 'twin' ? (
              <g fill={hairColor}>
                <ellipse cx="56" cy="150" rx="18" ry="48" transform="rotate(12 56 150)" />
                <ellipse cx="184" cy="150" rx="18" ry="48" transform="rotate(-12 184 150)" />
              </g>
            ) : null}
            {hairStyle === 'crown' ? (
              <g fill={hairColor}>
                <circle cx="72" cy="54" r="18" />
                <circle cx="168" cy="54" r="18" />
              </g>
            ) : null}
            {hairStyle === 'bob' ? (
              <path d="M68 88 Q62 146 74 162 L166 162 Q178 146 172 88 Z" fill={hairColor} />
            ) : null}

            {/* Legs & Shoes */}
            <rect x="102" y="220" width="13" height="44" rx="6" fill={skin} />
            <rect x="125" y="220" width="13" height="44" rx="6" fill={skin} />
            <ellipse cx="107" cy="266" rx="12" ry="7" fill={outfit.trim} />
            <ellipse cx="133" cy="266" rx="12" ry="7" fill={outfit.trim} />

            {/* Dress / Outfit */}
            <path
              d="M95 148 L145 148 L166 226 L74 226 Z"
              fill={outfit.primary}
              stroke={outfit.trim}
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <rect x="92" y="144" width="56" height="12" rx="6" fill={outfit.trim} />

            {/* Arms */}
            <rect x="77" y="150" width="15" height="48" rx="7.5" transform="rotate(18 85 150)" fill={skin} />
            <rect x="148" y="150" width="15" height="48" rx="7.5" transform="rotate(-18 155 150)" fill={skin} />

            {/* Neck & Head */}
            <rect x="111" y="128" width="18" height="22" rx="6" fill={skin} />
            <ellipse cx="120" cy="96" rx="44" ry="42" fill={skin} />

            {/* Cheek Blush */}
            <ellipse cx="94" cy="108" rx="8" ry="4.5" fill="#FB7185" opacity="0.35" />
            <ellipse cx="146" cy="108" rx="8" ry="4.5" fill="#FB7185" opacity="0.35" />

            {/* Eyes */}
            {eyes === 'shades' ? (
              <g>
                <rect x="82" y="84" width="32" height="18" rx="6" fill="#0F172A" stroke="#FFD43B" strokeWidth="2" />
                <rect x="126" y="84" width="32" height="18" rx="6" fill="#0F172A" stroke="#FFD43B" strokeWidth="2" />
                <line x1="114" y1="91" x2="126" y2="91" stroke="#FFD43B" strokeWidth="2.5" />
              </g>
            ) : (
              <g>
                <circle cx="99" cy="94" r="8.5" fill="#1E293B" />
                <circle cx="101.5" cy="91" r="2.8" fill="#FFFFFF" />
                {eyes === 'wink' ? (
                  <path d="M132 95 Q141 88 150 95" fill="none" stroke="#1E293B" strokeWidth="3.2" strokeLinecap="round" />
                ) : (
                  <>
                    <circle cx="141" cy="94" r="8.5" fill="#1E293B" />
                    <circle cx="143.5" cy="91" r="2.8" fill="#FFFFFF" />
                  </>
                )}
              </g>
            )}

            {/* Cute Smile */}
            <path d="M111 114 Q120 122 129 114" fill="none" stroke="#BE123C" strokeWidth="2.8" strokeLinecap="round" />

            {/* Front Bangs */}
            <path
              d="M74 90 Q78 48 120 48 Q162 48 166 90 Q144 68 120 76 Q96 68 74 90 Z"
              fill={hairColor}
            />

            {/* Tiara */}
            {propId === 'tiara' ? (
              <polygon
                points="94,54 105,34 120,46 135,34 146,54"
                fill="#FFD43B"
                stroke="#B45309"
                strokeWidth="2"
              />
            ) : null}

            {/* Handheld Props */}
            {propId === 'lamp' ? (
              <g transform="translate(154 185)">
                <ellipse cx="18" cy="14" rx="16" ry="9" fill="#FFD43B" stroke="#B45309" strokeWidth="2" />
                <path d="M32 10 L44 2" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
                <circle cx="46" cy="-4" r="5" fill="#34D399" opacity="0.8" />
              </g>
            ) : null}
            {propId === 'bag' ? (
              <g transform="translate(156 184)">
                <rect x="0" y="6" width="26" height="28" rx="4" fill="#EC4899" stroke="#FDE68A" strokeWidth="2" />
                <path d="M7 6 Q13 -4 19 6" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
              </g>
            ) : null}
          </svg>
        </div>

        {/* Customization Wardrobe Controls */}
        <div className="bg-[#3C1447]/90 border border-pink-400/30 rounded-2xl p-5 space-y-4 text-pink-50">
          <div>
            <span className="text-xs font-bold text-pink-200 uppercase tracking-wider block mb-2">
              Skin Tone
            </span>
            <div className="flex flex-wrap gap-2">
              {SKIN_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setSkin(tone);
                  }}
                  className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                    skin === tone ? 'border-white scale-110 ring-2 ring-pink-400' : 'border-pink-200/40'
                  }`}
                  style={{ backgroundColor: tone }}
                  aria-label={`Select skin tone ${tone}`}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-bold text-pink-200 uppercase tracking-wider block mb-2">
              Hairstyle &amp; Color
            </span>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {HAIR_STYLES.map((hs) => (
                <button
                  key={hs.id}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setHairStyle(hs.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    hairStyle === hs.id
                      ? 'bg-pink-500 text-white'
                      : 'bg-purple-900/75 text-pink-100 hover:bg-purple-800'
                  }`}
                >
                  {hs.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {HAIR_COLORS.map((hc) => (
                <button
                  key={hc}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setHairColor(hc);
                  }}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                    hairColor === hc ? 'border-white scale-110 ring-2 ring-pink-400' : 'border-purple-200/40'
                  }`}
                  style={{ backgroundColor: hc }}
                  aria-label={`Select hair color ${hc}`}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-bold text-pink-200 uppercase tracking-wider block mb-2">
              Eyes &amp; Expression
            </span>
            <div className="flex flex-wrap gap-2">
              {EYES_STYLES.map((es) => (
                <button
                  key={es.id}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setEyes(es.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    eyes === es.id
                      ? 'bg-pink-500 text-white'
                      : 'bg-purple-900/75 text-pink-100 hover:bg-purple-800'
                  }`}
                >
                  {es.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-bold text-pink-200 uppercase tracking-wider block mb-2">
              Outfits
            </span>
            <div className="flex flex-wrap gap-2">
              {OUTFITS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setOutfitId(o.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    outfitId === o.id
                      ? 'bg-pink-500 text-white'
                      : 'bg-purple-900/75 text-pink-100 hover:bg-purple-800'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-bold text-pink-200 uppercase tracking-wider block mb-2">
              Magical Props &amp; Backdrop
            </span>
            <div className="flex flex-wrap gap-2 mb-2.5">
              {PROPS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setPropId(p.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    propId === p.id
                      ? 'bg-amber-300 text-[#2B1236]'
                      : 'bg-purple-900/75 text-pink-100 hover:bg-purple-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    ensureStarted();
                    playMoveFx(mutedRef.current);
                    setBackdropId(b.id);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    backdropId === b.id
                      ? 'bg-fuchsia-500 text-white'
                      : 'bg-purple-950/80 text-pink-200 hover:bg-purple-900'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
