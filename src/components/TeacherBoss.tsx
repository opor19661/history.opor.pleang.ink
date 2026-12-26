import { useEffect, useId, useState } from 'react';

export type BossMood = 'idle' | 'hit' | 'laugh' | 'critical' | 'exploding' | 'gone';

interface TeacherBossProps {
  correctCount: number;
  mood: BossMood;
  speechText?: string | null;
  speechTone?: 'taunt' | 'panic' | 'critical';
  variant?: 'title' | 'battle' | 'thumbnail';
}

const CARTOON_IDLE_SRC = '/src/assets/images/teacher_boss_cartoon_1798275710423.jpg';
const CARTOON_LAUGH_SRC = '/src/assets/images/teacher_boss_laugh_1798275713689.jpg';

// Cache chroma-keyed transparent PNG data URLs at module level so conversion runs only once
const keyedCache = new Map<string, string>();
const pendingCache = new Map<string, Promise<string>>();

function removeChromaGreen(src: string): Promise<string> {
  const existing = keyedCache.get(src);
  if (existing) return Promise.resolve(existing);

  const pending = pendingCache.get(src);
  if (pending) return pending;

  const task = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const maxRB = r > b ? r : b;
          const gDom = g - maxRB;

          if (g > 105 && gDom > 42) {
            // Smooth alpha fade from opaque (gDom <= 42) to transparent (gDom >= 88)
            const t = Math.max(0, Math.min(1, (88 - gDom) / 46));
            data[i + 3] = Math.round(data[i + 3] * t * t);
            // Edge despill so zero green fringe remains around black ink outlines
            if (g > maxRB + 10) {
              data[i + 1] = Math.min(g, maxRB + 10);
            }
          } else if (g > 85 && gDom > 18) {
            // Mild despill on anti-aliased fringe pixels next to the green backdrop
            data[i + 1] = Math.min(g, maxRB + 14);
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const outUrl = canvas.toDataURL('image/png');
        keyedCache.set(src, outUrl);
        resolve(outUrl);
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });

  pendingCache.set(src, task);
  return task;
}

export function TeacherBoss({
  correctCount,
  mood,
  speechText,
  speechTone = 'panic',
  variant = 'battle',
}: TeacherBossProps) {
  const rawId = useId();
  const filterId = `boss-crack-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const [idleUrl, setIdleUrl] = useState<string | null>(() => keyedCache.get(CARTOON_IDLE_SRC) ?? null);
  const [laughUrl, setLaughUrl] = useState<string | null>(() => keyedCache.get(CARTOON_LAUGH_SRC) ?? null);

  useEffect(() => {
    let active = true;
    void removeChromaGreen(CARTOON_IDLE_SRC).then((url) => {
      if (active) setIdleUrl(url);
    });
    void removeChromaGreen(CARTOON_LAUGH_SRC).then((url) => {
      if (active) setLaughUrl(url);
    });
    return () => {
      active = false;
    };
  }, []);

  if (mood === 'gone') {
    return null;
  }

  const isStatic = variant === 'title' || variant === 'thumbnail';
  const isTitle = variant === 'title';
  const isThumbnail = variant === 'thumbnail';
  const isLaughing = mood === 'laugh';

  const activeSpriteUrl = isLaughing ? laughUrl : idleUrl;

  // Inflation growth curve: cartoon teacher visibly balloons wider & taller on every correct answer!
  const clamped = Math.min(20, Math.max(0, correctCount));
  const scaleX = isStatic ? 1 : mood === 'exploding' ? 2.55 : 0.78 + clamped * 0.076;
  const scaleY = isStatic ? 1 : mood === 'exploding' ? 2.15 : 0.78 + clamped * 0.056;

  // Heat intensity climbs from 0..1 after 6 correct answers
  const heat = isStatic ? 0 : Math.max(0, Math.min(1, (clamped - 6) / 12));
  const showCracksLevel = isStatic
    ? 0
    : mood === 'exploding'
      ? 3
      : clamped >= 17
        ? 3
        : clamped >= 14
          ? 2
          : clamped >= 10
            ? 1
            : 0;

  // Dynamic glowing rim aura following the exact transparent cartoon silhouette
  const glowColor = isLaughing
    ? 'rgba(239, 68, 68, 0.88)'
    : mood === 'exploding'
      ? 'rgba(255, 244, 180, 1)'
      : heat > 0.65
        ? `rgba(239, 68, 68, ${(0.45 + heat * 0.5).toFixed(2)})`
        : heat > 0.25
          ? `rgba(245, 158, 11, ${(0.32 + heat * 0.42).toFixed(2)})`
          : 'rgba(229, 162, 58, 0.36)';

  const outerShadowFilter = `drop-shadow(0 0 ${Math.round(12 + heat * 24)}px ${glowColor}) drop-shadow(0 18px 24px rgba(0, 0, 0, 0.76))`;

  const motionClass = isLaughing
    ? 'anim-boss-laugh'
    : mood === 'hit'
      ? 'anim-boss-hit'
      : mood === 'exploding' || clamped >= 17
        ? 'anim-boss-critical'
        : clamped >= 12
          ? 'anim-boss-tremble'
          : 'anim-boss-breathe';

  const imageFilter =
    mood === 'exploding'
      ? 'brightness(2.15) contrast(1.35) saturate(1.45)'
      : isLaughing
        ? 'contrast(1.1) saturate(1.16)'
        : heat > 0
          ? `contrast(${(1.03 + heat * 0.14).toFixed(2)}) saturate(${(1.04 + heat * 0.38).toFixed(2)}) brightness(${(1 + heat * 0.1).toFixed(2)})`
          : 'contrast(1.04) brightness(0.99)';

  const bubbleClasses =
    speechTone === 'taunt'
      ? 'bg-[#b91c1c] text-white border-[#fca5a5]/75'
      : speechTone === 'critical'
        ? 'bg-[#dc2626] text-[#fef08a] border-[#fde047]'
        : 'bg-[#1b2128]/95 text-[#f4efe6] border-[#e5a23a]/75';

  return (
    <div className="relative flex flex-col items-center justify-end h-full select-none pointer-events-none">
      {/* Reaction speech bubble positioned safely in the upper stage */}
      {speechText && !isStatic && mood !== 'exploding' && (
        <div
          className={`anim-bubble-pop absolute top-3 sm:top-5 left-1/2 translate-x-6 sm:translate-x-24 md:translate-x-32 z-30 max-w-[180px] sm:max-w-[230px] px-3.5 py-2 rounded-lg border shadow-xl text-xs sm:text-sm font-bold leading-snug ${bubbleClasses}`}
        >
          <span>{speechText}</span>
          <span
            aria-hidden="true"
            className="absolute -left-1.5 bottom-2.5 w-3 h-3 rotate-45 border-l border-b border-inherit bg-inherit"
          />
        </div>
      )}

      {/* Boss scaling anchor: cartoon grows dramatically upward & outward from sneakers */}
      <div
        className="relative origin-bottom transition-transform duration-500 ease-[cubic-bezier(0.22,1.35,0.36,1)]"
        style={{
          transform: `scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
          filter: outerShadowFilter,
        }}
      >
        <div
          className={`relative ${motionClass} ${
            isThumbnail
              ? 'h-[168px]'
              : isTitle
                ? 'h-[310px] sm:h-[395px] lg:h-[465px]'
                : 'h-[210px] sm:h-[250px] md:h-[275px]'
          } aspect-[3/4]`}
        >
          {activeSpriteUrl && (
            <img
              src={activeSpriteUrl}
              alt={
                isLaughing
                  ? 'บอสครูลายเสือเวอร์ชันการ์ตูนกำลังหัวเราะเยาะ'
                  : 'บอสครูลายเสือเวอร์ชันการ์ตูนผู้บัญชาการทัพ'
              }
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-contain object-bottom transition-[filter] duration-300"
              style={{ filter: imageFilter }}
            />
          )}

          {/* Subtle glowing overheat tint pulsing over the cartoon silhouette */}
          {heat > 0.14 && !isLaughing && (
            <div
              aria-hidden="true"
              className="absolute inset-0 mix-blend-color-dodge transition-opacity duration-500"
              style={{
                background: `radial-gradient(ellipse at 50% 48%, rgba(255, 115, 29, ${(heat * 0.48).toFixed(2)}) 0%, rgba(220, 38, 38, ${(heat * 0.28).toFixed(2)}) 45%, transparent 72%)`,
              }}
            />
          )}

          {/* Progressive glowing fracture cracks signaling imminent explosion */}
          {showCracksLevel > 0 && !isLaughing && (
            <svg
              viewBox="0 0 100 133"
              className="absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              <defs>
                <filter id={filterId}>
                  <feGaussianBlur stdDeviation="1.3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <g
                fill="none"
                stroke={showCracksLevel >= 3 ? '#fff7d6' : '#fbbf24'}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#${filterId})`}
                opacity={showCracksLevel === 1 ? 0.65 : showCracksLevel === 2 ? 0.88 : 1}
              >
                <path d="M48,50 L53,61 L46,72 L52,82" strokeWidth={showCracksLevel >= 3 ? 2.1 : 1.3} />
                <path d="M53,61 L64,67 L70,74" strokeWidth={showCracksLevel >= 3 ? 1.6 : 1.0} />

                {showCracksLevel >= 2 && (
                  <>
                    <path d="M46,72 L34,68 L28,76" strokeWidth="1.3" />
                    <path d="M52,82 L61,94 L57,104" strokeWidth="1.3" />
                    <path d="M38,44 L43,53 L35,61" strokeWidth="1.2" />
                    <path d="M60,46 L56,55 L67,59" strokeWidth="1.2" />
                  </>
                )}

                {showCracksLevel >= 3 && (
                  <>
                    <path d="M48,50 L46,35 L52,26" strokeWidth="1.6" stroke="#ffffff" />
                    <path d="M46,35 L38,29" strokeWidth="1.2" stroke="#fef08a" />
                    <path d="M52,82 L39,92 L43,106" strokeWidth="1.5" stroke="#fef08a" />
                    <path d="M64,67 L76,62" strokeWidth="1.3" stroke="#ffffff" />
                    <circle cx="50" cy="68" r="6" fill="rgba(255,235,130,0.45)" stroke="none" />
                  </>
                )}
              </g>
            </svg>
          )}
        </div>
      </div>

      {/* Soft grounded smoke mist fading sneakers gently into the battlefield */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 inset-x-0 h-10 sm:h-12 bg-gradient-to-t from-[#0d1014] via-[#0d1014]/45 to-transparent z-20"
      />
    </div>
  );
}
