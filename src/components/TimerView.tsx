import { useCallback, useEffect, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { formatSecondsClock } from '../lib/progression';
import { playSoundCue } from '../lib/sound';

type TimerMode = 'interval' | 'countdown' | 'stopwatch';
type IntervalPhase = 'work' | 'rest';

interface TimerViewProps {
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export function TimerView({ soundEnabled, onToggleSound }: TimerViewProps) {
  const [mode, setMode] = useState<TimerMode>('interval');
  const [running, setRunning] = useState(false);

  // Interval Config & State
  const [workSec, setWorkSec] = useState(40);
  const [restSec, setRestSec] = useState(20);
  const [totalRounds, setTotalRounds] = useState(6);
  const [currentRound, setCurrentRound] = useState(1);
  const [intervalPhase, setIntervalPhase] = useState<IntervalPhase>('work');
  const [intervalRemaining, setIntervalRemaining] = useState(40);
  const [intervalDone, setIntervalDone] = useState(false);

  // Countdown Config & State
  const [countdownDuration, setCountdownDuration] = useState(60);
  const [countdownRemaining, setCountdownRemaining] = useState(60);

  // Stopwatch State
  const [stopwatchSec, setStopwatchSec] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);

  const handleReset = useCallback(() => {
    setRunning(false);
    setIntervalDone(false);
    if (mode === 'interval') {
      setIntervalPhase('work');
      setCurrentRound(1);
      setIntervalRemaining(workSec);
    } else if (mode === 'countdown') {
      setCountdownRemaining(countdownDuration);
    } else {
      setStopwatchSec(0);
      setLaps([]);
    }
  }, [mode, workSec, countdownDuration]);

  const handleModeSwitch = (nextMode: TimerMode) => {
    setRunning(false);
    setIntervalDone(false);
    setMode(nextMode);
  };

  // Main Timer Tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (mode === 'stopwatch') {
        setStopwatchSec((s) => s + 1);
      } else if (mode === 'countdown') {
        setCountdownRemaining((prev) => {
          if (prev <= 1) {
            setRunning(false);
            playSoundCue('complete', soundEnabled);
            return 0;
          }
          if (prev <= 4) playSoundCue('tick', soundEnabled);
          return prev - 1;
        });
      } else if (mode === 'interval') {
        setIntervalRemaining((prev) => {
          if (prev > 1) {
            if (prev <= 4) playSoundCue('tick', soundEnabled);
            return prev - 1;
          }
          return 0;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, soundEnabled]);

  // Handle Interval Phase Transition
  useEffect(() => {
    if (mode !== 'interval' || !running || intervalRemaining !== 0) return;

    if (intervalPhase === 'work') {
      if (currentRound >= totalRounds) {
        setRunning(false);
        setIntervalDone(true);
        playSoundCue('complete', soundEnabled);
      } else {
        setIntervalPhase('rest');
        setIntervalRemaining(restSec);
        playSoundCue('rest', soundEnabled);
      }
    } else {
      setCurrentRound((r) => r + 1);
      setIntervalPhase('work');
      setIntervalRemaining(workSec);
      playSoundCue('start', soundEnabled);
    }
  }, [
    mode,
    running,
    intervalRemaining,
    intervalPhase,
    currentRound,
    totalRounds,
    restSec,
    workSec,
    soundEnabled,
  ]);

  // Spacebar / R keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setRunning((prev) => {
          if (!prev) playSoundCue('start', soundEnabled);
          return !prev;
        });
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') {
        handleReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset, soundEnabled]);

  const toggleStart = () => {
    if (mode === 'interval' && intervalDone) {
      handleReset();
      setRunning(true);
      playSoundCue('start', soundEnabled);
      return;
    }
    if (mode === 'countdown' && countdownRemaining === 0) {
      setCountdownRemaining(countdownDuration);
    }
    setRunning((prev) => {
      if (!prev) playSoundCue('start', soundEnabled);
      return !prev;
    });
  };

  // Ring geometry
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  let progressRatio = 1;
  let displayClock = '00:00';
  let phaseLabel = 'Готов к старту';
  let ringColor = '#C8F135';

  if (mode === 'interval') {
    const total = intervalPhase === 'work' ? workSec : restSec;
    progressRatio = total > 0 ? intervalRemaining / total : 0;
    displayClock = formatSecondsClock(intervalRemaining);
    if (intervalDone) {
      phaseLabel = 'Интервалы завершены';
      ringColor = '#22C55E';
      progressRatio = 1;
    } else if (intervalPhase === 'work') {
      phaseLabel = `Работа · Раунд ${currentRound}/${totalRounds}`;
      ringColor = '#C8F135';
    } else {
      phaseLabel = `Отдых · Раунд ${currentRound}/${totalRounds}`;
      ringColor = '#F59E0B';
    }
  } else if (mode === 'countdown') {
    progressRatio = countdownDuration > 0 ? countdownRemaining / countdownDuration : 0;
    displayClock = formatSecondsClock(countdownRemaining);
    phaseLabel = countdownRemaining === 0 ? 'Время вышло' : running ? 'Идёт отсчёт' : 'Обратный отсчёт';
    ringColor = countdownRemaining === 0 ? '#22C55E' : '#C8F135';
  } else {
    progressRatio = (stopwatchSec % 60) / 60;
    displayClock = formatSecondsClock(stopwatchSec);
    phaseLabel = running ? 'Секундомер активен' : 'Секундомер';
    ringColor = '#C8F135';
  }

  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, progressRatio)));

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 pb-4 md:pb-6 border-b border-white/[0.07]">
        <div className="space-y-1.5 min-w-0">
          <div className="text-xs font-medium text-[#8B95A5]">
            <span>Атлетический хронометр</span>
            <span className="hidden md:inline"> · Горячие клавиши: Пробел / R</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-semibold tracking-tight text-white">
            Таймер тренировок
          </h1>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto min-w-0">
          <div className="flex-1 md:flex-initial grid grid-cols-3 md:flex items-center p-1 rounded-lg bg-[#12151B] border border-white/[0.08] min-w-0">
            {(
              [
                { id: 'interval', label: 'Интервалы', shortLabel: 'Интервалы' },
                { id: 'countdown', label: 'Обратный отсчёт', shortLabel: 'Отсчёт' },
                { id: 'stopwatch', label: 'Секундомер', shortLabel: 'Секундомер' },
              ] as Array<{ id: TimerMode; label: string; shortLabel: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeSwitch(tab.id)}
                className={`px-2 sm:px-3.5 py-2 rounded-md text-[11px] sm:text-xs font-medium text-center truncate transition-colors cursor-pointer ${
                  mode === tab.id
                    ? 'bg-[#C8F135] text-[#0B0D10]'
                    : 'text-[#8B95A5] hover:text-white'
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'}
            className="min-h-[40px] min-w-[40px] shrink-0 px-2.5 sm:px-3 rounded-lg bg-[#12151B] border border-white/[0.08] hover:border-white/25 flex items-center justify-center text-[#CBD5E1] cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#C8F135]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#64748B]" />
            )}
          </button>
        </div>
      </section>

      {/* Main Two-Column Timer Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-stretch">
        {/* Left: Circular Dial & Primary Controls */}
        <div className="lg:col-span-7 bg-[#12151B] border border-white/[0.07] rounded-2xl p-5 sm:p-8 md:p-10 flex flex-col items-center justify-center space-y-5 sm:space-y-8">
          <div className="text-xs font-medium text-[#CBD5E1] text-center">{phaseLabel}</div>

          <div className="relative w-48 h-48 sm:w-64 sm:h-64 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 260 260">
              <circle
                cx="130"
                cy="130"
                r={radius}
                stroke="rgba(255,255,255,0.07)"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="130"
                cy="130"
                r={radius}
                stroke={ringColor}
                strokeWidth="8"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono-tabular text-4xl sm:text-5xl md:text-6xl font-semibold text-white tracking-tight">
                {displayClock}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={toggleStart}
              className="flex-1 sm:flex-initial min-h-[46px] sm:min-h-[48px] sm:min-w-[148px] px-4 sm:px-6 py-2.5 sm:py-3 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{running ? 'Пауза' : 'Старт'}</span>
            </button>

            {mode === 'stopwatch' && running && (
              <button
                type="button"
                onClick={() => setLaps((prev) => [stopwatchSec, ...prev])}
                className="flex-1 sm:flex-initial min-h-[46px] sm:min-h-[48px] px-4 sm:px-5 py-2.5 sm:py-3 rounded-lg border border-white/15 bg-[#181C24] hover:border-white/30 text-sm font-medium text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span>Круг</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="flex-1 sm:flex-initial min-h-[46px] sm:min-h-[48px] px-4 sm:px-5 py-2.5 sm:py-3 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-sm font-medium text-[#CBD5E1] flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Сброс</span>
            </button>
          </div>
        </div>

        {/* Right: Mode Parameters / Laps */}
        <div className="lg:col-span-5 bg-[#12151B] border border-white/[0.07] rounded-2xl p-5 sm:p-6 md:p-8 flex flex-col justify-between space-y-5 sm:space-y-6">
          {mode === 'interval' && (
            <div className="space-y-4 sm:space-y-6">
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                  Параметры интервалов
                </h2>
                <p className="text-xs text-[#8B95A5] mt-1">
                  Настройте длительность работы, паузы и количество раундов.
                </p>
              </div>

              <div className="space-y-3.5 sm:space-y-5">
                <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-white/[0.06]">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">Работа</div>
                    <div className="text-xs text-[#64748B]">Секунд в подходе</div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => {
                        const v = Math.max(10, workSec - 5);
                        setWorkSec(v);
                        if (intervalPhase === 'work') setIntervalRemaining(v);
                      }}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#181C24] border border-white/10 text-white disabled:opacity-40 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-12 sm:w-16 text-center font-mono-tabular text-sm text-white">
                      {workSec} с
                    </span>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => {
                        const v = Math.min(300, workSec + 5);
                        setWorkSec(v);
                        if (intervalPhase === 'work') setIntervalRemaining(v);
                      }}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#181C24] border border-white/10 text-white disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-white/[0.06]">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">Отдых</div>
                    <div className="text-xs text-[#64748B]">Секунд между раундами</div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => {
                        const v = Math.max(5, restSec - 5);
                        setRestSec(v);
                        if (intervalPhase === 'rest') setIntervalRemaining(v);
                      }}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#181C24] border border-white/10 text-white disabled:opacity-40 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-12 sm:w-16 text-center font-mono-tabular text-sm text-white">
                      {restSec} с
                    </span>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => {
                        const v = Math.min(180, restSec + 5);
                        setRestSec(v);
                        if (intervalPhase === 'rest') setIntervalRemaining(v);
                      }}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#181C24] border border-white/10 text-white disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">Раунды</div>
                    <div className="text-xs text-[#64748B]">Всего циклов</div>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => setTotalRounds((r) => Math.max(1, r - 1))}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#181C24] border border-white/10 text-white disabled:opacity-40 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-12 sm:w-16 text-center font-mono-tabular text-sm text-white">
                      {totalRounds}
                    </span>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => setTotalRounds((r) => Math.min(30, r + 1))}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#181C24] border border-white/10 text-white disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-3 sm:pt-4 border-t border-white/[0.06] flex items-center justify-between text-xs text-[#8B95A5]">
                <span>Общее время цикла</span>
                <span className="font-mono-tabular text-white">
                  {formatSecondsClock(workSec * totalRounds + restSec * Math.max(0, totalRounds - 1))}
                </span>
              </div>
            </div>
          )}

          {mode === 'countdown' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Быстрые пресеты
                </h2>
                <p className="text-xs text-[#8B95A5] mt-1">
                  Для планки, изометрических удержаний или паузы отдыха.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[30, 45, 60, 90, 120, 180].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={running}
                    onClick={() => {
                      setCountdownDuration(sec);
                      setCountdownRemaining(sec);
                    }}
                    className={`min-h-[44px] rounded-lg font-mono-tabular text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                      countdownDuration === sec
                        ? 'bg-[#C8F135] text-[#0B0D10] border-[#C8F135]'
                        : 'bg-[#181C24] text-[#CBD5E1] border-white/10 hover:border-white/25'
                    }`}
                  >
                    {sec < 60 ? `${sec} сек` : `${sec / 60} мин`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'stopwatch' && (
            <div className="space-y-4 flex-1 flex flex-col">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Отсечки кругов</h2>
                <p className="text-xs text-[#8B95A5] mt-1">
                  Нажмите «Круг» во время работы секундомера, чтобы фиксировать время подходов.
                </p>
              </div>

              {laps.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-[#64748B] border border-dashed border-white/10 rounded-xl p-6">
                  Отсечки ещё не добавлены
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto">
                  {laps.map((lapSec, idx) => (
                    <div
                      key={`${lapSec}-${idx}`}
                      className="py-2.5 flex items-center justify-between text-sm"
                    >
                      <span className="text-[#8B95A5]">Отсечка {laps.length - idx}</span>
                      <span className="font-mono-tabular text-white">
                        {formatSecondsClock(lapSec)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
