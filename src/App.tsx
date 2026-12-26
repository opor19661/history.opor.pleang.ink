import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  OPTION_LABELS,
  PASS_THRESHOLD,
  PreparedQuestion,
  TOTAL_QUESTIONS,
  prepareQuestions,
} from './data/questions';
import {
  getMuted,
  playBreachWarning,
  playClick,
  playCorrectInflate,
  playEvilLaugh,
  playExplosion,
  playVictoryFanfare,
  setMuted,
  stopAllSpeech,
  unlockAudio,
} from './lib/audio';
import { BossMood, TeacherBoss } from './components/TeacherBoss';
import { BurstEvent, ExplosionCanvas } from './components/ExplosionCanvas';

const BATTLEFIELD_BG_URL = '/src/assets/images/wwii_battlefield_bg_1798275174673.jpg';
const TANK_ARMY_URL = '/src/assets/images/wwii_tank_army_1798275175400.jpg';
const HIGH_SCORE_KEY = 'wwii_teacher_boss_best_score_v1';

type GamePhase = 'TITLE' | 'PLAYING' | 'EXPLODING' | 'DEFEAT_SEQUENCE' | 'SUMMARY';

interface AnswerRecord {
  questionId: number;
  question: string;
  category: string;
  chosenIndex: number;
  chosenText: string;
  correctIndex: number;
  correctText: string;
  isCorrect: boolean;
  explanation: string;
}

const WRONG_TAUNTS = [
  'ฮ่าๆๆๆ! ตอบผิดแล้ว!',
  'ฮ่าๆ! ทัพฉันจะบุกแล้ว!',
  'หึหึหึ แค่นี้ก็ตอบไม่ได้!',
  'ฮ่าๆๆๆ! อ่อนหัดจริง ๆ!',
  'ว้าฮ่าๆๆ! โดนปืนใหญ่แน่!',
];

const PANIC_LINES = [
  'อ๊าก! ทำไมตัวเริ่มตึง ๆ?',
  'เฮ้ย! หยุดตอบถูกได้แล้ว!',
  'รู้สึกเหมือนจะพองขึ้นนะ...',
  'โอ๊ย! เสื้อลายเสือจะขาดแล้ว!',
  'ไม่จริง! แรงดันพุ่งไม่หยุด!',
  'ชักจะแน่นเกินไปแล้วนะ!',
  'เฮ้ย ๆ ๆ ตัวฉันใหญ่อะไรขนาดนี้!',
  'หยุดนะ! จะแตกแล้วววว!!',
  'วิกฤตแล้ว! รอยร้าวเต็มตัว!!',
];

function getPanicLine(correctCount: number): string {
  if (correctCount >= 18) return 'ทะลุขีดจำกัด!! จะระเบิดแล้ววว!!';
  if (correctCount >= 16) return PANIC_LINES[8];
  if (correctCount >= 14) return PANIC_LINES[7];
  if (correctCount >= 12) return PANIC_LINES[6];
  if (correctCount >= 10) return PANIC_LINES[5];
  if (correctCount >= 8) return PANIC_LINES[4];
  if (correctCount >= 6) return PANIC_LINES[3];
  if (correctCount >= 4) return PANIC_LINES[2];
  if (correctCount >= 2) return PANIC_LINES[1];
  return PANIC_LINES[0];
}

function readBestScore(): number {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const num = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(num) && num >= 0 ? Math.min(TOTAL_QUESTIONS, num) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number) {
  try {
    const prev = readBestScore();
    if (score > prev) {
      window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [questions, setQuestions] = useState<PreparedQuestion[]>(() => prepareQuestions());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => readBestScore());

  const [bossMood, setBossMood] = useState<BossMood>('idle');
  const [speechText, setSpeechText] = useState<string | null>(null);
  const [speechTone, setSpeechTone] = useState<'taunt' | 'panic' | 'critical'>('panic');

  const [arenaShakeKey, setArenaShakeKey] = useState(0);
  const [flashKind, setFlashKind] = useState<'none' | 'hit' | 'wrong' | 'whiteout'>('none');
  const [flashKey, setFlashKey] = useState(0);
  const [burst, setBurst] = useState<BurstEvent | null>(null);
  const [breachBannerVisible, setBreachBannerVisible] = useState(false);

  const [muted, setMutedState] = useState<boolean>(() => getMuted());
  const [showReview, setShowReview] = useState(false);

  const timersRef = useRef<number[]>([]);
  const burstIdRef = useRef(0);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearScheduledTimers();
      stopAllSpeech();
    };
  }, [clearScheduledTimers]);

  const emitBurst = useCallback((type: BurstEvent['type'], originX = 0.5, originY = 0.52) => {
    burstIdRef.current += 1;
    setBurst({ id: burstIdRef.current, type, originX, originY });
  }, []);

  const triggerFlash = useCallback((kind: 'hit' | 'wrong' | 'whiteout') => {
    setFlashKind(kind);
    setFlashKey((k) => k + 1);
  }, []);

  const triggerShake = useCallback(() => {
    setArenaShakeKey((k) => k + 1);
  }, []);

  const toggleMute = useCallback(() => {
    unlockAudio();
    setMutedState((prev) => {
      const next = !prev;
      setMuted(next);
      return next;
    });
  }, []);

  const resetGameState = useCallback(
    (goToPlaying: boolean) => {
      clearScheduledTimers();
      stopAllSpeech();
      setQuestions(prepareQuestions());
      setCurrentIndex(0);
      setSelectedOption(null);
      setRecords([]);
      setCorrectCount(0);
      setWrongCount(0);
      setCurrentStreak(0);
      setMaxStreak(0);
      setBossMood('idle');
      setSpeechText(null);
      setSpeechTone('panic');
      setFlashKind('none');
      setBreachBannerVisible(false);
      setShowReview(false);
      setPhase(goToPlaying ? 'PLAYING' : 'TITLE');
    },
    [clearScheduledTimers]
  );

  const handleStartGame = useCallback(() => {
    unlockAudio();
    playClick();
    resetGameState(true);
  }, [resetGameState]);

  const currentQuestion = questions[currentIndex];
  const isAnswered = selectedOption !== null;
  const isLastQuestion = currentIndex === TOTAL_QUESTIONS - 1;
  const didWin = correctCount >= PASS_THRESHOLD;
  const remainingMistakesAllowed = Math.max(0, TOTAL_QUESTIONS - PASS_THRESHOLD - wrongCount);
  const pressurePct = Math.round((correctCount / PASS_THRESHOLD) * 100);

  const handleSelectOption = useCallback(
    (optionIndex: number) => {
      if (phase !== 'PLAYING' || selectedOption !== null || !currentQuestion) return;
      unlockAudio();

      const isCorrect = optionIndex === currentQuestion.correctIndex;
      setSelectedOption(optionIndex);

      const newRecord: AnswerRecord = {
        questionId: currentQuestion.id,
        question: currentQuestion.question,
        category: currentQuestion.category,
        chosenIndex: optionIndex,
        chosenText: currentQuestion.options[optionIndex],
        correctIndex: currentQuestion.correctIndex,
        correctText: currentQuestion.options[currentQuestion.correctIndex],
        isCorrect,
        explanation: currentQuestion.explanation,
      };
      setRecords((prev) => [...prev, newRecord]);

      if (isCorrect) {
        const nextCorrect = correctCount + 1;
        const nextStreak = currentStreak + 1;
        setCorrectCount(nextCorrect);
        setCurrentStreak(nextStreak);
        setMaxStreak((prev) => Math.max(prev, nextStreak));

        playCorrectInflate(nextCorrect);
        triggerFlash('hit');
        triggerShake();

        if (nextCorrect === PASS_THRESHOLD) {
          // Exciting breach milestone at 18/20!
          playBreachWarning();
          emitBurst('breach', 0.5, 0.52);
          setBossMood('critical');
          setSpeechTone('critical');
          setSpeechText('ทะลุ 18 ข้อแล้ว! ร่างกายจะระเบิด!!');
          setBreachBannerVisible(true);
          const t = window.setTimeout(() => setBreachBannerVisible(false), 2800);
          timersRef.current.push(t);
        } else {
          emitBurst('hit', 0.5, 0.52);
          setBossMood('hit');
          setSpeechTone(nextCorrect >= 15 ? 'critical' : 'panic');
          setSpeechText(getPanicLine(nextCorrect));
          const t = window.setTimeout(() => {
            setBossMood((m) => (m === 'hit' ? (nextCorrect >= 17 ? 'critical' : 'idle') : m));
          }, 420);
          timersRef.current.push(t);
        }
      } else {
        const nextWrong = wrongCount + 1;
        setWrongCount(nextWrong);
        setCurrentStreak(0);

        playEvilLaugh(false);
        triggerFlash('wrong');
        triggerShake();
        emitBurst('wrong', 0.5, 0.85);
        setBossMood('laugh');
        setSpeechTone('taunt');
        setSpeechText(WRONG_TAUNTS[Math.floor(Math.random() * WRONG_TAUNTS.length)]);

        const t = window.setTimeout(() => {
          setBossMood((m) => (m === 'laugh' ? (correctCount >= 17 ? 'critical' : 'idle') : m));
        }, 1750);
        timersRef.current.push(t);
      }
    },
    [
      phase,
      selectedOption,
      currentQuestion,
      correctCount,
      wrongCount,
      currentStreak,
      emitBurst,
      triggerFlash,
      triggerShake,
    ]
  );

  const handleNext = useCallback(() => {
    if (phase !== 'PLAYING' || selectedOption === null) return;
    unlockAudio();
    playClick();

    if (!isLastQuestion) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      setSpeechText(null);
      if (correctCount >= 17) {
        setBossMood('critical');
      } else {
        setBossMood('idle');
      }
      return;
    }

    // End of Question 20: persist best score and launch climax sequence!
    saveBestScore(correctCount);
    setBestScore((prev) => Math.max(prev, correctCount));

    if (correctCount >= PASS_THRESHOLD) {
      setPhase('EXPLODING');
      setSpeechText('ม่ายยยยย! ตัวจะแตกแล้วววว!!');
      setSpeechTone('critical');
      setBossMood('exploding');
      playExplosion();

      const tBlast = window.setTimeout(() => {
        triggerFlash('whiteout');
        triggerShake();
        emitBurst('detonate', 0.5, 0.54);
        setBossMood('gone');
      }, 560);

      const tAfterShock = window.setTimeout(() => {
        emitBurst('detonate', 0.42, 0.45);
        triggerShake();
      }, 1150);

      const tDone = window.setTimeout(() => {
        playVictoryFanfare();
        setPhase('SUMMARY');
      }, 2700);

      timersRef.current.push(tBlast, tAfterShock, tDone);
    } else {
      setPhase('DEFEAT_SEQUENCE');
      setBossMood('laugh');
      setSpeechTone('taunt');
      setSpeechText('ฮ่าๆๆๆๆ! ไม่ถึง 18 ข้อ แพ้ไปแล้ว!');
      triggerFlash('wrong');
      triggerShake();
      playEvilLaugh(true);

      const tDone = window.setTimeout(() => {
        setPhase('SUMMARY');
      }, 2350);
      timersRef.current.push(tDone);
    }
  }, [
    phase,
    selectedOption,
    isLastQuestion,
    correctCount,
    emitBurst,
    triggerFlash,
    triggerShake,
  ]);

  // Keyboard shortcuts: 1-4 to pick an answer, Enter/Space to advance
  useEffect(() => {
    if (phase !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (selectedOption === null) {
        if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          handleSelectOption(Number(e.key) - 1);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, selectedOption, handleSelectOption, handleNext]);

  // Subtle tank army advance as player gets answers wrong (tanks push menacingly closer!)
  const tankAdvanceScale = useMemo(() => {
    if (phase === 'DEFEAT_SEQUENCE') return 1.24;
    if (phase === 'EXPLODING') return 1.08;
    return 1.0 + Math.min(0.18, wrongCount * 0.025);
  }, [phase, wrongCount]);

  const accuracyPct = Math.round((correctCount / TOTAL_QUESTIONS) * 100);

  return (
    <div className="min-h-dvh flex flex-col bg-[#0d1014] text-[#f4efe6] overflow-x-hidden">
      {/* Top Bar Contract: single clean row, concise controls */}
      <header className="sticky top-0 z-40 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8 bg-[#0d1014]/92 backdrop-blur-md border-b border-[#d6c39a]/18">
        <button
          type="button"
          onClick={() => {
            playClick();
            resetGameState(false);
          }}
          className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f4efe6] hover:text-[#e5a23a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          สมรภูมิสงครามโลกครั้งที่ 2
        </button>

        {phase === 'PLAYING' || phase === 'EXPLODING' || phase === 'DEFEAT_SEQUENCE' ? (
          <div className="hidden md:flex items-center gap-2.5 text-xs sm:text-sm text-[#c8c0b1] font-mono tabular-nums whitespace-nowrap">
            <span>
              ข้อ <strong className="text-[#f4efe6]">{currentIndex + 1}</strong>/{TOTAL_QUESTIONS}
            </span>
            <span aria-hidden="true" className="text-[#696256]">
              ·
            </span>
            <span>
              ถูก <strong className="text-[#4ade80]">{correctCount}</strong>
            </span>
            <span aria-hidden="true" className="text-[#696256]">
              ·
            </span>
            <span>
              ผิด <strong className="text-[#f87171]">{wrongCount}</strong>
            </span>
            <span aria-hidden="true" className="text-[#696256]">
              ·
            </span>
            <span>เป้าหมาย {PASS_THRESHOLD}</span>
          </div>
        ) : (
          <div className="hidden md:flex items-center gap-2 text-xs text-[#a9a396] whitespace-nowrap">
            <span>20 คำถาม</span>
            <span aria-hidden="true">·</span>
            <span>4 ตัวเลือก</span>
            <span aria-hidden="true">·</span>
            <span>เกณฑ์ชนะ 18 ข้อขึ้นไป</span>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'เปิดเสียงเกม' : 'ปิดเสียงเกม'}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#d6c39a]/22 bg-[#171c22] text-[#e7e0d2] hover:bg-[#222933] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e5a23a]"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#f87171]" /> : <Volume2 className="w-4 h-4 text-[#e5a23a]" />}
            <span className="hidden sm:inline">{muted ? 'ปิดเสียง' : 'เปิดเสียง'}</span>
          </button>

          {phase !== 'TITLE' && (
            <button
              type="button"
              onClick={handleStartGame}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#e5a23a]/40 bg-[#e5a23a]/12 text-[#f7cf86] hover:bg-[#e5a23a]/22 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e5a23a]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>เริ่มใหม่</span>
            </button>
          )}
        </div>
      </header>

      {/* ==================== TITLE SCREEN ==================== */}
      {phase === 'TITLE' && (
        <main className="relative flex-1 flex items-center overflow-hidden">
          {/* Realistic WWII battlefield & advancing army background */}
          <img
            src={BATTLEFIELD_BG_URL}
            alt="สมรภูมิสงครามโลกครั้งที่ 2"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
          <img
            src={TANK_ARMY_URL}
            alt="กองทัพรถถังและทหารราบกำลังบุก"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-bottom mix-blend-lighten opacity-40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0d1014]/96 via-[#0d1014]/76 to-[#0d1014]/45"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0d1014] via-transparent to-[#0d1014]/65"
          />

          <ExplosionCanvas burst={null} className="absolute inset-0 w-full h-full z-10" />

          <div className="relative z-20 w-full max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Zone: Mission briefing & single dominant CTA */}
            <div className="lg:col-span-7 flex flex-col justify-center gap-6">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-[#e5a23a] font-medium">
                <span>ประวัติศาสตร์สงครามโลกครั้งที่ 2</span>
                <span aria-hidden="true" className="text-[#a9a396]">
                  ·
                </span>
                <span className="text-[#c8c0b1]">โหมดบอสไฟต์ 20 ข้อ</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.12] text-[#f4efe6] [text-wrap:balance]">
                หยุดยั้งทัพครู
                <span className="block text-[#e5a23a] mt-1">ก่อนบุกตีแนวหน้าแตก</span>
              </h1>

              <p className="text-base sm:text-lg text-[#d2cabd] leading-relaxed max-w-xl">
                บอสครูยกกองทัพรถถังบุกประชิดสนามเพลาะ! ตอบคำถาม 4 ตัวเลือกให้ถูกต้อง
                เพื่ออัดแรงดันให้ครูตัวพองโตขึ้นทีละนิดจนตัวแตกระเบิด — แต่ถ้าตอบผิด
                ระวังเสียงหัวเราะสุดชั่วร้ายและกระสุนปืนใหญ่สวนกลับ
              </p>

              {/* Clean unboxed rules strip (no pills, no nested cards) */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-4 border-y border-[#d6c39a]/20 text-sm text-[#e7e0d2]">
                <div>
                  <span className="text-[#a9a396] mr-1.5">จำนวนคำถาม</span>
                  <strong className="font-mono tabular-nums text-[#f4efe6]">20 ข้อ</strong>
                </div>
                <div>
                  <span className="text-[#a9a396] mr-1.5">เกณฑ์ชนะ</span>
                  <strong className="font-mono tabular-nums text-[#4ade80]">≥ 18 ข้อ</strong>
                </div>
                <div>
                  <span className="text-[#a9a396] mr-1.5">พลาดได้สูงสุด</span>
                  <strong className="font-mono tabular-nums text-[#f87171]">2 ข้อ</strong>
                </div>
                {bestScore > 0 && (
                  <div>
                    <span className="text-[#a9a396] mr-1.5">สถิติสูงสุด</span>
                    <strong className="font-mono tabular-nums text-[#e5a23a]">
                      {bestScore} / {TOTAL_QUESTIONS}
                    </strong>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={handleStartGame}
                  className="px-8 py-3.5 text-base font-bold rounded-md bg-[#e5a23a] text-[#111317] hover:bg-[#f0b451] active:scale-[0.98] transition-all shadow-[0_8px_28px_rgba(229,162,58,0.32)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fde047]"
                >
                  เริ่มเกม
                </button>
                <span className="text-xs sm:text-sm text-[#a9a396]">
                  เปิดเสียงเพื่อรับอรรถรสเสียงระเบิดและเสียงหัวเราะของบอสครู
                </span>
              </div>
            </div>

            {/* Right Zone: Teacher Boss standing before the tank column */}
            <div className="lg:col-span-5 relative flex items-end justify-center min-h-[300px] sm:min-h-[380px] lg:min-h-[470px]">
              <div
                aria-hidden="true"
                className="absolute inset-x-4 bottom-8 top-12 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(229,162,58,0.28)_0%,rgba(220,38,38,0.12)_45%,transparent_72%)] blur-2xl"
              />
              <TeacherBoss correctCount={0} mood="idle" variant="title" />
            </div>
          </div>
        </main>
      )}

      {/* ==================== PLAYING / EXPLODING / DEFEAT SEQUENCE ==================== */}
      {(phase === 'PLAYING' || phase === 'EXPLODING' || phase === 'DEFEAT_SEQUENCE') && (
        <main className="flex-1 flex flex-col">
          {/* Upper Cinematic Boss Battlefield Stage */}
          <section
            key={`arena-${arenaShakeKey}`}
            className={`relative w-full overflow-hidden border-b border-[#d6c39a]/24 bg-[#0b0e12] ${
              phase === 'EXPLODING' || phase === 'DEFEAT_SEQUENCE'
                ? 'h-[62dvh] sm:h-[66dvh]'
                : 'h-[38dvh] min-h-[250px] max-h-[395px] sm:h-[44dvh] sm:max-h-[430px]'
            } transition-[height] duration-500 ease-out ${arenaShakeKey > 0 ? 'anim-arena-shake' : ''}`}
          >
            {/* Layer 1: Distant WWII ruined dusk horizon & trenches */}
            <img
              src={BATTLEFIELD_BG_URL}
              alt="ฉากหลังสนามรบสงครามโลกครั้งที่ 2"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
            />

            {/* Layer 2: Advancing WWII tanks and troops (looms closer on wrong answers!) */}
            <img
              src={TANK_ARMY_URL}
              alt="ทัพรถถังและทหารกำลังเคลื่อนพลบุกโจมตี"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-bottom mix-blend-screen opacity-55 transition-transform duration-700 ease-out"
              style={{ transform: `scale(${tankAdvanceScale.toFixed(3)})` }}
            />

            {/* Atmospheric dusk scrim + searchlight beams */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-[#0d1014]/55 via-transparent to-[#0d1014]/88"
            />
            <div
              aria-hidden="true"
              className="anim-searchlight absolute -bottom-12 left-[22%] w-24 h-[140%] origin-bottom bg-gradient-to-t from-[#f6e4bc]/25 via-[#f6e4bc]/6 to-transparent blur-md pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="anim-searchlight absolute -bottom-12 right-[24%] w-28 h-[140%] origin-bottom bg-gradient-to-t from-[#f5b041]/22 via-[#f5b041]/5 to-transparent blur-md pointer-events-none [animation-delay:-4s]"
            />

            {/* Ambient creeping battlefield smoke */}
            <div
              aria-hidden="true"
              className="anim-smoke-drift absolute -inset-x-10 bottom-0 h-32 bg-[radial-gradient(ellipse_at_bottom,rgba(24,22,20,0.85)_0%,rgba(68,52,36,0.28)_50%,transparent_75%)] pointer-events-none"
            />

            {/* Danger red vignette during wrong answers or defeat sequence */}
            {(bossMood === 'laugh' || phase === 'DEFEAT_SEQUENCE') && (
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_32%,rgba(185,28,28,0.62)_100%)] pointer-events-none z-10"
              />
            )}

            {/* Centered Teacher Boss (scales up progressively with every correct answer!) */}
            <div className="relative z-10 w-full h-full flex items-end justify-center">
              <TeacherBoss
                correctCount={correctCount}
                mood={bossMood}
                speechText={speechText}
                speechTone={speechTone}
                variant="battle"
              />
            </div>

            {/* Canvas layer for embers, hit sparks, shockwaves & explosion leopard shreds */}
            <ExplosionCanvas burst={burst} className="absolute inset-0 w-full h-full z-20" />

            {/* Impact / detonation flashes */}
            {flashKind !== 'none' && (
              <div
                key={`flash-${flashKey}`}
                aria-hidden="true"
                className={`absolute inset-0 pointer-events-none z-30 ${
                  flashKind === 'whiteout'
                    ? 'bg-[radial-gradient(circle_at_center,#ffffff_0%,#fde047_45%,#f97316_85%)] anim-whiteout-blast'
                    : flashKind === 'wrong'
                      ? 'bg-[#dc2626] anim-crimson-flash'
                      : 'bg-[#fbbf24] anim-impact-flash'
                }`}
              />
            )}

            {/* Breach milestone announcement when hitting 18/20 */}
            {breachBannerVisible && phase === 'PLAYING' && (
              <div className="absolute inset-x-0 top-14 sm:top-12 flex justify-center z-30 pointer-events-none px-4">
                <div className="anim-bubble-pop px-5 py-2 rounded-md bg-[#dc2626]/95 border border-[#fde047] shadow-2xl text-sm sm:text-base font-bold text-[#fef08a] text-center">
                  ทะลุ 18 ข้อแล้ว! แรงดันเกินขีดจำกัด ตอบต่อเพื่อระเบิดครูเต็มแรง
                </div>
              </div>
            )}

            {/* Minimal, unobtrusive HUD overlays docked at top corners of the arena */}
            <div className="absolute top-3 left-3 sm:left-5 z-30 w-[180px] sm:w-[235px]">
              <div className="flex items-baseline justify-between gap-2 text-xs font-mono tabular-nums mb-1">
                <span className="font-sans font-semibold text-[#f4efe6] truncate">
                  {correctCount >= PASS_THRESHOLD ? 'แรงดันวิกฤต!' : 'แรงดันระเบิดครู'}
                </span>
                <span className={correctCount >= PASS_THRESHOLD ? 'text-[#fde047] font-bold' : 'text-[#e5a23a]'}>
                  {pressurePct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-sm bg-[#0d1014]/85 border border-[#d6c39a]/28 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-500 ease-out ${
                    correctCount >= PASS_THRESHOLD
                      ? 'bg-gradient-to-r from-[#f59e0b] via-[#ef4444] to-[#fef08a]'
                      : correctCount >= 12
                        ? 'bg-gradient-to-r from-[#e5a23a] to-[#ef4444]'
                        : 'bg-[#e5a23a]'
                  }`}
                  style={{ width: `${Math.min(100, (correctCount / PASS_THRESHOLD) * 100)}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] text-[#c8c0b1] font-mono tabular-nums">
                ถูก {correctCount} / {PASS_THRESHOLD} เพื่อระเบิดครู
              </div>
            </div>

            <div className="absolute top-3 right-3 sm:right-5 z-30 text-right">
              <div className="text-xs text-[#c8c0b1] font-mono tabular-nums md:hidden mb-0.5">
                ข้อ {currentIndex + 1}/{TOTAL_QUESTIONS}
              </div>
              <div
                className={`text-xs sm:text-sm font-semibold ${
                  wrongCount > TOTAL_QUESTIONS - PASS_THRESHOLD
                    ? 'text-[#f87171]'
                    : remainingMistakesAllowed === 0
                      ? 'text-[#fde047]'
                      : 'text-[#e7e0d2]'
                }`}
              >
                {wrongCount > TOTAL_QUESTIONS - PASS_THRESHOLD
                  ? 'แต้มไม่ถึง 18 ข้อแล้ว'
                  : remainingMistakesAllowed === 0
                    ? 'ห้ามพลาดอีกแม้แต่ข้อเดียว!'
                    : `พลาดได้อีก ${remainingMistakesAllowed} ข้อ`}
              </div>
              {currentStreak >= 2 && (
                <div className="text-[11px] text-[#e5a23a] font-mono tabular-nums mt-0.5">
                  ตอบถูกต่อเนื่อง {currentStreak} ข้อ
                </div>
              )}
            </div>

            {/* Climax caption overlays */}
            {phase === 'EXPLODING' && (
              <div className="absolute inset-x-0 bottom-8 flex justify-center z-30 px-4">
                <div className="px-6 py-2.5 rounded-md bg-[#0d1014]/82 border border-[#fde047]/60 text-lg sm:text-2xl font-bold text-[#fde047] shadow-2xl">
                  ครูตัวแตกระเบิดแล้ว!
                </div>
              </div>
            )}
            {phase === 'DEFEAT_SEQUENCE' && (
              <div className="absolute inset-x-0 bottom-8 flex justify-center z-30 px-4">
                <div className="px-6 py-2.5 rounded-md bg-[#7f1d1d]/90 border border-[#fca5a5]/60 text-lg sm:text-2xl font-bold text-white shadow-2xl">
                  ทัพครูบุกตีแนวหน้าแตก!
                </div>
              </div>
            )}
          </section>

          {/* Lower Tactical Quiz Combat Deck */}
          {phase === 'PLAYING' && currentQuestion && (
            <section className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col justify-between gap-4">
              {/* Question Header */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm text-[#e5a23a]">
                  <span className="font-mono tabular-nums font-bold">
                    ข้อที่ {currentIndex + 1} / {TOTAL_QUESTIONS}
                  </span>
                  <span aria-hidden="true" className="text-[#696256]">
                    ·
                  </span>
                  <span className="text-[#b8b0a1]">{currentQuestion.category}</span>
                </div>
                <h2 className="text-lg sm:text-xl lg:text-2xl font-bold text-[#f4efe6] leading-snug [text-wrap:balance]">
                  {currentQuestion.question}
                </h2>
              </div>

              {/* 2x2 Grid of 4 Answer Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt, idx) => {
                  const isCorrectOpt = idx === currentQuestion.correctIndex;
                  const isChosenOpt = idx === selectedOption;

                  let buttonStyle =
                    'bg-[#171c22] border-[#d6c39a]/22 text-[#f4efe6] hover:bg-[#222933] hover:border-[#e5a23a]/70';
                  let statusLabel: string | null = null;
                  let StatusIcon: typeof Check | null = null;

                  if (isAnswered) {
                    if (isCorrectOpt) {
                      buttonStyle =
                        'bg-[#14532d]/85 border-[#4ade80] text-[#f0fdf4] ring-1 ring-[#4ade80]/50';
                      statusLabel = 'ถูกต้อง';
                      StatusIcon = Check;
                    } else if (isChosenOpt && !isCorrectOpt) {
                      buttonStyle =
                        'bg-[#7f1d1d]/85 border-[#f87171] text-[#fef2f2] ring-1 ring-[#f87171]/50';
                      statusLabel = 'ผิด';
                      StatusIcon = X;
                    } else {
                      buttonStyle = 'bg-[#13171c] border-[#d6c39a]/10 text-[#7d776b] opacity-65';
                    }
                  }

                  return (
                    <button
                      key={`${currentQuestion.id}-${idx}`}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handleSelectOption(idx)}
                      className={`group flex items-center justify-between gap-3 px-4 py-3.5 sm:py-4 min-h-[56px] rounded-md border text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#e5a23a] ${
                        isAnswered ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
                      } ${buttonStyle}`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono text-sm font-bold text-[#e5a23a] shrink-0 pt-0.5">
                          {OPTION_LABELS[idx]}
                        </span>
                        <span className="text-sm sm:text-base font-medium leading-snug">{opt}</span>
                      </div>

                      {StatusIcon && statusLabel ? (
                        <span className="flex items-center gap-1 text-xs font-bold shrink-0">
                          <StatusIcon className="w-4 h-4" />
                          <span>{statusLabel}</span>
                        </span>
                      ) : (
                        !isAnswered && (
                          <span className="hidden lg:inline font-mono text-[11px] text-[#696256] group-hover:text-[#e5a23a] shrink-0">
                            {idx + 1}
                          </span>
                        )
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Feedback & Explanation Row + Next Action */}
              <div className="min-h-[60px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#d6c39a]/14">
                {isAnswered ? (
                  <>
                    <div className="text-xs sm:text-sm leading-relaxed text-[#d9d2c4]">
                      <strong
                        className={
                          selectedOption === currentQuestion.correctIndex
                            ? 'text-[#4ade80] mr-2'
                            : 'text-[#f87171] mr-2'
                        }
                      >
                        {selectedOption === currentQuestion.correctIndex
                          ? 'ตอบถูก! บอสครูตัวใหญ่ขึ้นอีกขั้น:'
                          : 'ตอบผิด! บอสครูหัวเราะเยาะ:'}
                      </strong>
                      <span>{currentQuestion.explanation}</span>
                    </div>

                    <button
                      type="button"
                      onClick={handleNext}
                      className="px-6 py-2.5 text-sm font-bold rounded-md bg-[#e5a23a] text-[#111317] hover:bg-[#f0b451] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fde047]"
                    >
                      {isLastQuestion
                        ? correctCount >= PASS_THRESHOLD
                          ? 'จุดชนวนระเบิดครู!'
                          : 'ดูสรุปผลการรบ'
                        : 'ข้อถัดไป'}
                    </button>
                  </>
                ) : (
                  <div className="flex items-center justify-between w-full text-xs text-[#8e887b]">
                    <span>เลือกคำตอบเพื่อโจมตีบอสครู (กดปุ่ม 1–4 บนคีย์บอร์ดได้)</span>
                    <span className="font-mono tabular-nums">
                      เกณฑ์ชนะ: {PASS_THRESHOLD}/{TOTAL_QUESTIONS}
                    </span>
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      )}

      {/* ==================== END GAME SUMMARY SCREEN ==================== */}
      {phase === 'SUMMARY' && (
        <main className="relative flex-1 overflow-hidden">
          <img
            src={didWin ? BATTLEFIELD_BG_URL : TANK_ARMY_URL}
            alt="สรุปผลการรบสงครามโลกครั้งที่ 2"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-30"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#0d1014]/92 via-[#0d1014]/88 to-[#0d1014]"
          />

          <div className="relative z-10 max-w-4xl mx-auto px-5 sm:px-8 py-10 sm:py-12 space-y-8">
            {/* Hero Result Block */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-[#d6c39a]/22">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {didWin ? (
                    <>
                      <Trophy className="w-5 h-5 text-[#e5a23a]" />
                      <span className="text-[#4ade80]">ภารกิจสำเร็จ · ชัยชนะเด็ดขาด</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="w-5 h-5 text-[#f87171]" />
                      <span className="text-[#f87171]">ภารกิจล้มเหลว · แพ้ทัพครู</span>
                    </>
                  )}
                </div>

                <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#f4efe6] [text-wrap:balance]">
                  {didWin ? 'ชนะ! ครูตัวแตกระเบิดแล้ว' : 'แพ้! คะแนนไม่ถึงเกณฑ์ 18 ข้อ'}
                </h1>

                <p className="text-sm sm:text-base text-[#cfc7b8] max-w-xl leading-relaxed">
                  {didWin
                    ? `ยอดเยี่ยมมาก! คุณตอบถูกครบเกณฑ์และอัดแรงดันจนบอสครูลายเสือระเบิดเป็นจุณ ปกป้องแนวหน้าสงครามโลกครั้งที่ 2 ได้สำเร็จ`
                    : `คุณขาดอีกเพียง ${PASS_THRESHOLD - correctCount} ข้อ ก็จะระเบิดบอสครูได้สำเร็จ ทบทวนเฉลยด้านล่างแล้วกลับมาแก้มืออีกครั้ง!`}
                </p>
              </div>

              {/* Big Tabular Final Score */}
              <div className="shrink-0 sm:text-right">
                <div className="text-xs text-[#a9a396] mb-1">คะแนนที่ตอบถูก</div>
                <div className="font-mono tabular-nums text-5xl sm:text-6xl font-bold text-[#f4efe6] leading-none">
                  {correctCount}
                  <span className="text-2xl sm:text-3xl text-[#8e887b]"> / {TOTAL_QUESTIONS}</span>
                </div>
                <div
                  className={`mt-2 font-mono tabular-nums text-sm font-semibold ${
                    didWin ? 'text-[#4ade80]' : 'text-[#f87171]'
                  }`}
                >
                  ความแม่นยำ {accuracyPct}%
                </div>
              </div>
            </div>

            {/* 4 Clean Unboxed Summary Columns */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
              <div>
                <div className="text-xs text-[#a9a396]">ตอบถูก</div>
                <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#4ade80] mt-1">
                  {correctCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#a9a396]">ตอบผิด</div>
                <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#f87171] mt-1">
                  {wrongCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#a9a396]">สตรีคสูงสุด</div>
                <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#e5a23a] mt-1">
                  {maxStreak}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#a9a396]">สถิติสูงสุดในเครื่อง</div>
                <div className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#f4efe6] mt-1">
                  {bestScore} / {TOTAL_QUESTIONS}
                </div>
              </div>
            </div>

            {/* Defeat portrait visual reminder (shows boss teacher still standing!) */}
            {!didWin && (
              <div className="flex flex-col sm:flex-row items-center gap-6 py-5 px-6 rounded-md bg-[#171c22]/85 border border-[#f87171]/30">
                <div className="relative h-44 w-36 shrink-0 overflow-hidden flex items-end justify-center rounded-sm bg-[#0d1014]/60 border border-[#f87171]/25">
                  <TeacherBoss correctCount={Math.min(16, correctCount)} mood="laugh" variant="thumbnail" />
                </div>
                <div className="space-y-1.5 text-center sm:text-left">
                  <div className="text-lg font-bold text-[#fca5a5]">
                    “ฮ่าๆๆๆๆ! ยังไม่ถึง 18 ข้อ เอาใหม่ไหมล่ะ?”
                  </div>
                  <p className="text-sm text-[#cfc7b8]">
                    บอสครูยังยืนหัวเราะเยาะอยู่หน้าทัพรถถัง กลับไปตอบคำถามให้ได้ 18 ข้อขึ้นไปเพื่อระเบิดให้สิ้นซาก
                  </p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleStartGame}
                className="flex items-center gap-2 px-7 py-3 text-base font-bold rounded-md bg-[#e5a23a] text-[#111317] hover:bg-[#f0b451] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#fde047]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>เล่นใหม่อีกครั้ง</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  setShowReview((s) => !s);
                }}
                className="flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md border border-[#d6c39a]/28 bg-[#171c22] text-[#f4efe6] hover:bg-[#222933] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e5a23a]"
              >
                <span>{showReview ? 'ซ่อนเฉลยทั้งหมด' : 'ดูเฉลยทั้ง 20 ข้อ'}</span>
                {showReview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>

            {/* Collapsible 20-Question Review Table */}
            {showReview && (
              <div className="mt-4 border border-[#d6c39a]/20 rounded-md overflow-hidden bg-[#12161c]/95">
                <div className="px-4 py-3 border-b border-[#d6c39a]/18 text-sm font-bold text-[#e5a23a]">
                  สรุปคำตอบและเฉลยทั้ง {TOTAL_QUESTIONS} ข้อ
                </div>
                <div className="divide-y divide-[#d6c39a]/12 max-h-[420px] overflow-y-auto tactical-scroll">
                  {records.map((rec, idx) => (
                    <div key={rec.questionId} className="p-4 flex items-start gap-3">
                      <div className="shrink-0 pt-0.5">
                        {rec.isCorrect ? (
                          <Check className="w-4 h-4 text-[#4ade80]" aria-label="ตอบถูก" />
                        ) : (
                          <X className="w-4 h-4 text-[#f87171]" aria-label="ตอบผิด" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="text-xs text-[#a9a396]">
                          <span className="font-mono tabular-nums">ข้อ {idx + 1}</span>
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          <span>{rec.category}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#f4efe6] leading-snug">
                          {rec.question}
                        </div>
                        <div className="text-xs sm:text-sm space-x-3">
                          <span className={rec.isCorrect ? 'text-[#4ade80]' : 'text-[#f87171]'}>
                            คำตอบของคุณ: {rec.chosenText}
                          </span>
                          {!rec.isCorrect && (
                            <span className="text-[#4ade80]">เฉลย: {rec.correctText}</span>
                          )}
                        </div>
                        <p className="text-xs text-[#b5ad9f] leading-relaxed">{rec.explanation}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
