import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  calculateExerciseForWeek,
  formatDurationHuman,
  formatSecondsClock,
  getDayFocusLabel,
  getDayOfWeekIndex,
  getTodayDateString,
  getWeeklyLoadMultiplierPct,
} from '../lib/progression';
import { playSoundCue } from '../lib/sound';
import {
  ComputedExercise,
  UserProfile,
  WorkoutExerciseLog,
  WorkoutLog,
} from '../types/workout';

interface WorkoutViewProps {
  profile: UserProfile;
  workouts: WorkoutLog[];
  saving: boolean;
  onSaveWorkout: (payload: {
    date: string;
    weekNumber: number;
    dayOfWeek: number;
    durationSeconds: number;
    totalReps: number;
    totalHoldSeconds: number;
    completionPct: number;
    exercises: WorkoutExerciseLog[];
    notes: string;
  }) => Promise<void>;
  onAdvanceWeek: () => Promise<void>;
  onToggleSound: () => void;
}

type RunnerPhase = 'idle' | 'work' | 'rest' | 'finished';

interface ExerciseProgress {
  completedSets: number;
  actualTotal: number;
}

export function WorkoutView({
  profile,
  workouts,
  saving,
  onSaveWorkout,
  onAdvanceWeek,
  onToggleSound,
}: WorkoutViewProps) {
  const todayStr = getTodayDateString();
  const dayOfWeek = getDayOfWeekIndex(todayStr);
  const dayInfo = getDayFocusLabel(dayOfWeek);
  const loadBoostPct = getWeeklyLoadMultiplierPct(profile.currentWeek, profile.weeklyStepPct);

  const computedExercises: ComputedExercise[] = useMemo(
    () =>
      profile.exercises
        .filter((ex) => ex.enabled)
        .map((ex) =>
          calculateExerciseForWeek(
            ex,
            profile.currentWeek,
            profile.level,
            profile.weeklyStepPct,
            dayOfWeek
          )
        ),
    [profile.exercises, profile.currentWeek, profile.level, profile.weeklyStepPct, dayOfWeek]
  );

  const [progressMap, setProgressMap] = useState<Record<string, ExerciseProgress>>({});
  const [notes, setNotes] = useState('');
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // Guided Timer State
  const [phase, setPhase] = useState<RunnerPhase>('idle');
  const [activeExIdx, setActiveExIdx] = useState(0);
  const [activeSetNum, setActiveSetNum] = useState(1);
  const [countdownSec, setCountdownSec] = useState(0);
  const [countdownTotalSec, setCountdownTotalSec] = useState(1);
  const [timerPaused, setTimerPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const sessionRunningRef = useRef(false);

  // Keep progressMap synced when profile exercises or week changes
  useEffect(() => {
    setProgressMap((prev) => {
      const next: Record<string, ExerciseProgress> = {};
      for (const ex of computedExercises) {
        if (prev[ex.id]) {
          next[ex.id] = prev[ex.id];
        } else {
          next[ex.id] = { completedSets: 0, actualTotal: 0 };
        }
      }
      return next;
    });
  }, [computedExercises]);

  // Total session stopwatch while workout is active
  useEffect(() => {
    sessionRunningRef.current = phase === 'work' || phase === 'rest';
    if (!sessionRunningRef.current || timerPaused) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, timerPaused]);

  const currentExercise = computedExercises[activeExIdx] ?? null;

  // Countdown tick for rest or timed work (plank)
  useEffect(() => {
    if (timerPaused) return;
    const needsCountdown =
      phase === 'rest' || (phase === 'work' && currentExercise?.type === 'time');
    if (!needsCountdown) return;

    const id = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          return 0;
        }
        if (prev <= 4) {
          playSoundCue('tick', profile.soundEnabled);
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [phase, timerPaused, currentExercise?.type, profile.soundEnabled]);

  // Transition when countdown reaches 0
  useEffect(() => {
    if (countdownSec !== 0) return;
    if (phase === 'work' && currentExercise?.type === 'time') {
      completeCurrentSet();
    } else if (phase === 'rest') {
      playSoundCue('start', profile.soundEnabled);
      setPhase('work');
      if (currentExercise?.type === 'time') {
        setCountdownTotalSec(currentExercise.targetValue);
        setCountdownSec(currentExercise.targetValue);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownSec]);

  const startGuidedWorkout = (startAtIndex = 0) => {
    if (computedExercises.length === 0) return;
    const ex = computedExercises[startAtIndex] ?? computedExercises[0];
    const existingCompleted = progressMap[ex.id]?.completedSets ?? 0;
    const nextSet = Math.min(ex.targetSets, existingCompleted + 1);

    setActiveExIdx(startAtIndex);
    setActiveSetNum(nextSet);
    setTimerPaused(false);
    setPhase('work');
    setSavedBanner(null);

    if (ex.type === 'time') {
      setCountdownTotalSec(ex.targetValue);
      setCountdownSec(ex.targetValue);
    } else {
      setCountdownSec(0);
      setCountdownTotalSec(1);
    }
    playSoundCue('start', profile.soundEnabled);
  };

  const advanceToNextSetOrExercise = (fromExIdx: number, fromSetNum: number) => {
    const ex = computedExercises[fromExIdx];
    if (!ex) {
      setPhase('finished');
      playSoundCue('complete', profile.soundEnabled);
      return;
    }

    if (fromSetNum < ex.targetSets) {
      setActiveSetNum(fromSetNum + 1);
      const restTime = ex.restSeconds || profile.restSecondsDefault;
      setCountdownTotalSec(restTime);
      setCountdownSec(restTime);
      setPhase('rest');
      playSoundCue('rest', profile.soundEnabled);
      return;
    }

    if (fromExIdx + 1 < computedExercises.length) {
      const nextIdx = fromExIdx + 1;
      setActiveExIdx(nextIdx);
      setActiveSetNum(1);
      const restTime = ex.restSeconds || profile.restSecondsDefault;
      setCountdownTotalSec(restTime);
      setCountdownSec(restTime);
      setPhase('rest');
      playSoundCue('rest', profile.soundEnabled);
      return;
    }

    setPhase('finished');
    playSoundCue('complete', profile.soundEnabled);
  };

  const completeCurrentSet = () => {
    if (!currentExercise) return;
    setProgressMap((prev) => {
      const current = prev[currentExercise.id] ?? { completedSets: 0, actualTotal: 0 };
      const newSets = Math.min(currentExercise.targetSets, Math.max(current.completedSets + 1, activeSetNum));
      const newTotal = newSets * currentExercise.targetValue;
      return {
        ...prev,
        [currentExercise.id]: {
          completedSets: newSets,
          actualTotal: Math.max(current.actualTotal, newTotal),
        },
      };
    });

    advanceToNextSetOrExercise(activeExIdx, activeSetNum);
  };

  const handleSetPillClick = (ex: ComputedExercise, setIndex: number, exIdx: number) => {
    const current = progressMap[ex.id] ?? { completedSets: 0, actualTotal: 0 };
    const clickedSet = setIndex + 1;
    const isUnchecking = current.completedSets === clickedSet;
    const nextSets = isUnchecking ? clickedSet - 1 : clickedSet;

    setProgressMap((prev) => ({
      ...prev,
      [ex.id]: {
        completedSets: nextSets,
        actualTotal: nextSets * ex.targetValue,
      },
    }));

    if (!isUnchecking) {
      playSoundCue('rest', profile.soundEnabled);
      if (phase === 'idle' || phase === 'finished') {
        if (clickedSet < ex.targetSets) {
          setActiveExIdx(exIdx);
          setActiveSetNum(clickedSet + 1);
          const rest = ex.restSeconds || profile.restSecondsDefault;
          setCountdownTotalSec(rest);
          setCountdownSec(rest);
          setTimerPaused(false);
          setPhase('rest');
        } else if (exIdx + 1 < computedExercises.length) {
          setActiveExIdx(exIdx + 1);
          setActiveSetNum(1);
          const rest = ex.restSeconds || profile.restSecondsDefault;
          setCountdownTotalSec(rest);
          setCountdownSec(rest);
          setTimerPaused(false);
          setPhase('rest');
        }
      }
    }
  };

  const handleAdjustTotal = (ex: ComputedExercise, delta: number) => {
    const step = ex.type === 'time' ? 5 * delta : delta;
    setProgressMap((prev) => {
      const current = prev[ex.id] ?? { completedSets: 0, actualTotal: 0 };
      const updatedTotal = Math.max(0, current.actualTotal + step);
      const inferredSets = Math.min(
        ex.targetSets,
        Math.ceil(updatedTotal / Math.max(1, ex.targetValue))
      );
      return {
        ...prev,
        [ex.id]: {
          completedSets: inferredSets,
          actualTotal: updatedTotal,
        },
      };
    });
  };

  const summary = useMemo(() => {
    let targetReps = 0;
    let targetHoldSec = 0;
    let doneReps = 0;
    let doneHoldSec = 0;
    let totalTargetSets = 0;
    let totalDoneSets = 0;

    for (const ex of computedExercises) {
      const prog = progressMap[ex.id] ?? { completedSets: 0, actualTotal: 0 };
      totalTargetSets += ex.targetSets;
      totalDoneSets += Math.min(ex.targetSets, prog.completedSets);
      if (ex.type === 'time') {
        targetHoldSec += ex.totalTarget;
        doneHoldSec += prog.actualTotal;
      } else {
        targetReps += ex.totalTarget;
        doneReps += prog.actualTotal;
      }
    }

    const totalPlanUnits = targetReps + targetHoldSec;
    const totalDoneUnits = doneReps + doneHoldSec;
    const completionPct =
      totalPlanUnits > 0
        ? Math.min(100, Math.round((totalDoneUnits / totalPlanUnits) * 100))
        : 0;

    return {
      targetReps,
      targetHoldSec,
      doneReps,
      doneHoldSec,
      totalTargetSets,
      totalDoneSets,
      completionPct,
    };
  }, [computedExercises, progressMap]);

  const todayLogs = useMemo(
    () => workouts.filter((w) => w.date === todayStr),
    [workouts, todayStr]
  );

  const currentWeekLogsCount = useMemo(() => {
    const dates = new Set(
      workouts.filter((w) => w.weekNumber === profile.currentWeek).map((w) => w.date)
    );
    return dates.size;
  }, [workouts, profile.currentWeek]);

  const handleSaveSession = async () => {
    const exerciseLogs: WorkoutExerciseLog[] = computedExercises.map((ex) => {
      const prog = progressMap[ex.id] ?? { completedSets: 0, actualTotal: 0 };
      return {
        id: ex.id,
        name: ex.name,
        type: ex.type,
        targetSets: ex.targetSets,
        completedSets: prog.completedSets,
        targetValue: ex.targetValue,
        completedTotal: prog.actualTotal,
      };
    });

    const finalDuration = elapsedSec > 0 ? elapsedSec : Math.max(60, summary.totalDoneSets * 45);

    await onSaveWorkout({
      date: todayStr,
      weekNumber: profile.currentWeek,
      dayOfWeek,
      durationSeconds: finalDuration,
      totalReps: summary.doneReps,
      totalHoldSeconds: summary.doneHoldSec,
      completionPct: summary.completionPct,
      exercises: exerciseLogs,
      notes: notes.trim().slice(0, 300),
    });

    setSavedBanner('Тренировка сохранена в статистику');
    setPhase('idle');
    setElapsedSec(0);
    setNotes('');
    playSoundCue('complete', profile.soundEnabled);
  };

  const handleResetProgress = () => {
    const empty: Record<string, ExerciseProgress> = {};
    for (const ex of computedExercises) {
      empty[ex.id] = { completedSets: 0, actualTotal: 0 };
    }
    setProgressMap(empty);
    setPhase('idle');
    setElapsedSec(0);
    setTimerPaused(false);
    setSavedBanner(null);
  };

  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringRatio =
    countdownTotalSec > 0 ? Math.max(0, Math.min(1, countdownSec / countdownTotalSec)) : 0;
  const ringOffset = ringCircumference * (1 - ringRatio);

  return (
    <div className="space-y-8">
      {/* Header Section */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-white/[0.07]">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#8B95A5]">
            <span className="text-[#C8F135]">Неделя {profile.currentWeek}</span>
            <span aria-hidden="true">·</span>
            <span>День {dayOfWeek} из 7</span>
            <span aria-hidden="true">·</span>
            <span>+{loadBoostPct}% к базе</span>
            <span aria-hidden="true">·</span>
            <span>{dayInfo.title}</span>
            {profile.reminderEnabled && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Старт в {profile.reminderTime}</span>
              </>
            )}
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-white">
            {dayInfo.isRecovery ? 'Лёгкое восстановление' : 'Ежедневная тренировка'}
          </h1>
          <p className="text-sm md:text-base text-[#94A3B8] leading-relaxed">
            {dayInfo.subtitle}. Выполняйте подходы с таймером отдыха — с каждой новой неделей объём и повторения растут автоматически.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={profile.soundEnabled ? 'Выключить звук таймера' : 'Включить звук таймера'}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-white/10 bg-[#12151B] hover:border-white/25 text-xs font-medium text-[#CBD5E1] flex items-center gap-2 transition-colors cursor-pointer"
          >
            {profile.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#C8F135]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#64748B]" />
            )}
            <span>{profile.soundEnabled ? 'Звук вкл' : 'Без звука'}</span>
          </button>

          {phase === 'idle' || phase === 'finished' ? (
            <button
              type="button"
              onClick={() => startGuidedWorkout(0)}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Начать с таймером</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPhase('idle');
                setTimerPaused(false);
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-lg border border-white/15 bg-[#12151B] hover:border-white/30 text-white text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              Свернуть таймер
            </button>
          )}
        </div>
      </section>

      {/* Week Progression Nudge */}
      {currentWeekLogsCount >= 5 && (
        <div className="bg-[#12151B] border border-[#C8F135]/30 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-white">
              Неделя {profile.currentWeek} почти пройдена ({currentWeekLogsCount} дн.)
            </div>
            <p className="text-xs text-[#94A3B8]">
              Вы готовы перейти на Неделю {profile.currentWeek + 1} с увеличением нагрузки на +{profile.weeklyStepPct}%.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onAdvanceWeek()}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Перейти на Неделю {profile.currentWeek + 1}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Выполнение плана</div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">
            {summary.completionPct}%
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            {summary.totalDoneSets} из {summary.totalTargetSets} подходов
          </div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Повторения</div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">
            {summary.doneReps}
            <span className="text-sm font-normal text-[#64748B]"> / {summary.targetReps}</span>
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Отжимания, ноги, пресс</div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Изометрия (планка)</div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">
            {summary.doneHoldSec}
            <span className="text-sm font-normal text-[#64748B]"> / {summary.targetHoldSec} с</span>
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Стабилизация кора</div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Время сессии</div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {formatSecondsClock(elapsedSec)}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            {todayLogs.length > 0
              ? `Сегодня записей: ${todayLogs.length}`
              : 'Активный секундомер'}
          </div>
        </div>
      </div>

      {/* Active Guided Timer Focus Panel */}
      {(phase === 'work' || phase === 'rest' || phase === 'finished') && (
        <section className="bg-[#12151B] border border-white/10 rounded-2xl p-6 md:p-8">
          {phase === 'finished' ? (
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[#22C55E]">Цикл завершён</div>
                <h2 className="font-display text-2xl font-semibold text-white">
                  Все подходы выполнены за {formatDurationHuman(elapsedSec)}
                </h2>
                <p className="text-sm text-[#94A3B8]">
                  Сохраните результат внизу страницы, чтобы обновить серию дней и недельную статистику.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSaveSession()}
                disabled={saving}
                className="min-h-[48px] px-6 py-3 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] disabled:opacity-60 text-[#0B0D10] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {saving ? 'Сохранение...' : 'Сохранить тренировку'}
              </button>
            </div>
          ) : (
            currentExercise && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                {/* Circular Ring & Countdown */}
                <div className="md:col-span-5 flex items-center gap-6">
                  <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                    <svg className="w-32 h-32 -rotate-90" viewBox="0 0 120 120">
                      <circle
                        cx="60"
                        cy="60"
                        r={ringRadius}
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="6"
                        fill="none"
                      />
                      {(phase === 'rest' || currentExercise.type === 'time') && (
                        <circle
                          cx="60"
                          cy="60"
                          r={ringRadius}
                          stroke={phase === 'rest' ? '#F59E0B' : '#C8F135'}
                          strokeWidth="6"
                          strokeLinecap="round"
                          fill="none"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          className="transition-[stroke-dashoffset] duration-300 ease-linear"
                        />
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      {phase === 'rest' || currentExercise.type === 'time' ? (
                        <span className="font-mono-tabular text-2xl font-semibold text-white">
                          {formatSecondsClock(countdownSec)}
                        </span>
                      ) : (
                        <span className="font-display text-2xl font-semibold text-white tabular-nums">
                          {currentExercise.targetValue}
                        </span>
                      )}
                      <span className="text-[11px] text-[#8B95A5]">
                        {phase === 'rest'
                          ? 'Отдых'
                          : currentExercise.type === 'time'
                            ? 'Держим'
                            : 'Повторений'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="text-xs font-medium text-[#C8F135]">
                      {phase === 'rest' ? 'Пауза восстановления' : 'Активный подход'}
                    </div>
                    <h2 className="font-display text-xl md:text-2xl font-semibold text-white truncate">
                      {currentExercise.name}
                    </h2>
                    <div className="text-xs text-[#94A3B8] tabular-nums">
                      Подход {activeSetNum} из {currentExercise.targetSets} · Упражнение {activeExIdx + 1}/{computedExercises.length}
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="md:col-span-7 flex flex-wrap items-center md:justify-end gap-3">
                  {phase === 'rest' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setTimerPaused((p) => !p)}
                        className="min-h-[44px] px-4 py-2.5 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-sm font-medium text-white flex items-center gap-2 cursor-pointer"
                      >
                        {timerPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                        <span>{timerPaused ? 'Продолжить' : 'Пауза'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCountdownSec((s) => s + 15);
                          setCountdownTotalSec((t) => t + 15);
                        }}
                        className="min-h-[44px] px-4 py-2.5 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-sm font-medium text-[#CBD5E1] tabular-nums cursor-pointer"
                      >
                        +15 сек
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhase('work');
                          if (currentExercise.type === 'time') {
                            setCountdownTotalSec(currentExercise.targetValue);
                            setCountdownSec(currentExercise.targetValue);
                          }
                          playSoundCue('start', profile.soundEnabled);
                        }}
                        className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-sm font-semibold flex items-center gap-2 cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4" />
                        <span>К подходу</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {currentExercise.type === 'time' && (
                        <button
                          type="button"
                          onClick={() => setTimerPaused((p) => !p)}
                          className="min-h-[44px] px-4 py-2.5 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-sm font-medium text-white flex items-center gap-2 cursor-pointer"
                        >
                          {timerPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                          <span>{timerPaused ? 'Продолжить' : 'Пауза'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={completeCurrentSet}
                        className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-sm font-semibold flex items-center gap-2 cursor-pointer"
                      >
                        <Check className="w-4 h-4" strokeWidth={2.5} />
                        <span>Подход выполнен</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Exercise List (Single Elevation Surface with Hairline Dividers) */}
      <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-white">
            Комплекс на сегодня
          </h2>
          <button
            type="button"
            onClick={handleResetProgress}
            className="text-xs text-[#8B95A5] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Сбросить отметки</span>
          </button>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {computedExercises.map((ex, idx) => {
            const prog = progressMap[ex.id] ?? { completedSets: 0, actualTotal: 0 };
            const isFullyDone = prog.completedSets >= ex.targetSets;
            const unitLabel = ex.type === 'time' ? 'сек' : 'повт.';
            const isCurrentActive =
              (phase === 'work' || phase === 'rest') && activeExIdx === idx;

            return (
              <div
                key={ex.id}
                className={`px-6 py-5 transition-colors ${
                  isCurrentActive ? 'bg-white/[0.03]' : ''
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                  {/* Exercise Info */}
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-3">
                      <span className="font-mono-tabular text-xs text-[#64748B]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <h3 className="font-display text-lg font-medium text-white truncate">
                        {ex.name}
                      </h3>
                      {isFullyDone && (
                        <span className="text-xs font-medium text-[#22C55E]">Выполнено</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B95A5] pl-7">
                      <span>{ex.muscleGroup}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#CBD5E1] tabular-nums">
                        План: {ex.targetSets} × {ex.targetValue} {unitLabel}
                      </span>
                      {ex.loadDeltaPct > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#C8F135] tabular-nums">
                            +{ex.loadDeltaPct}% к Неделе 1
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Отдых {ex.restSeconds} с</span>
                    </div>
                  </div>

                  {/* Interactive Sets + Fine Adjustment */}
                  <div className="flex flex-wrap items-center gap-4 pl-7 lg:pl-0">
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: ex.targetSets }).map((_, sIdx) => {
                        const checked = prog.completedSets > sIdx;
                        return (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => handleSetPillClick(ex, sIdx, idx)}
                            aria-label={`${ex.name}: подход ${sIdx + 1}`}
                            className={`min-w-[40px] min-h-[40px] rounded-lg font-mono-tabular text-xs font-semibold transition-colors flex items-center justify-center cursor-pointer ${
                              checked
                                ? 'bg-[#C8F135] text-[#0B0D10]'
                                : 'bg-[#181C24] border border-white/10 text-[#94A3B8] hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {checked ? <Check className="w-4 h-4" strokeWidth={2.5} /> : sIdx + 1}
                          </button>
                        );
                      })}
                    </div>

                    {/* Actual Total Fine Control */}
                    <div className="flex items-center bg-[#181C24] border border-white/10 rounded-lg overflow-hidden">
                      <button
                        type="button"
                        onClick={() => handleAdjustTotal(ex, -1)}
                        aria-label={`Уменьшить итог для ${ex.name}`}
                        className="w-10 h-10 flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 font-mono-tabular text-xs text-white min-w-[68px] text-center">
                        {prog.actualTotal} {ex.type === 'time' ? 'с' : 'повт.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustTotal(ex, 1)}
                        aria-label={`Увеличить итог для ${ex.name}`}
                        className="w-10 h-10 flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-white/[0.05] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => startGuidedWorkout(idx)}
                      className="min-h-[40px] px-3 py-2 rounded-lg border border-white/10 hover:border-white/25 text-xs font-medium text-[#CBD5E1] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Таймер
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Save Workout Footer */}
      <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={300}
            placeholder="Краткая заметка о самочувствии или технике (необязательно)..."
            className="w-full bg-[#0B0D10] border border-white/10 focus:border-[#C8F135]/60 rounded-lg px-4 py-3 text-sm text-white placeholder:text-[#64748B] focus:outline-none transition-colors"
          />
          {savedBanner && (
            <div className="mt-2 text-xs font-medium text-[#22C55E]">{savedBanner}</div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleSaveSession()}
          disabled={saving || (summary.doneReps === 0 && summary.doneHoldSec === 0)}
          className="min-h-[48px] px-6 py-3 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] disabled:bg-white/10 disabled:text-[#64748B] text-[#0B0D10] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {saving ? 'Сохранение...' : 'Завершить и сохранить'}
        </button>
      </section>
    </div>
  );
}
