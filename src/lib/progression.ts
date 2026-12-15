import {
  ComputedExercise,
  ExerciseConfig,
  FitnessLevel,
  UserProfile,
  WeeklyStepPct,
  WorkoutLog,
} from '../types/workout';

export const DEFAULT_EXERCISES: ExerciseConfig[] = [
  {
    id: 'pushups',
    name: 'Отжимания от пола',
    muscleGroup: 'Грудь · Трицепсы · Плечи',
    type: 'reps',
    baseSets: 3,
    baseValue: 10,
    restSeconds: 45,
    enabled: true,
  },
  {
    id: 'squats',
    name: 'Приседания',
    muscleGroup: 'Квадрицепсы · Ягодицы',
    type: 'reps',
    baseSets: 3,
    baseValue: 15,
    restSeconds: 45,
    enabled: true,
  },
  {
    id: 'plank',
    name: 'Планка',
    muscleGroup: 'Кор · Поясница',
    type: 'time',
    baseSets: 3,
    baseValue: 30,
    restSeconds: 40,
    enabled: true,
  },
  {
    id: 'crunches',
    name: 'Скручивания на пресс',
    muscleGroup: 'Прямая мышца живота',
    type: 'reps',
    baseSets: 3,
    baseValue: 14,
    restSeconds: 40,
    enabled: true,
  },
  {
    id: 'lunges',
    name: 'Выпады на месте',
    muscleGroup: 'Ноги · Баланс',
    type: 'reps',
    baseSets: 3,
    baseValue: 12,
    restSeconds: 45,
    enabled: true,
  },
  {
    id: 'burpees',
    name: 'Бёрпи',
    muscleGroup: 'Выносливость · Всё тело',
    type: 'reps',
    baseSets: 3,
    baseValue: 8,
    restSeconds: 60,
    enabled: true,
  },
];

export const LEVEL_MULTIPLIER: Record<FitnessLevel, number> = {
  beginner: 0.75,
  intermediate: 1.0,
  advanced: 1.35,
};

export const LEVEL_LABELS: Record<FitnessLevel, string> = {
  beginner: 'Новичок',
  intermediate: 'Средний',
  advanced: 'Продвинутый',
};

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDefaultProfile(ownerId = 'local'): UserProfile {
  return {
    ownerId,
    level: 'intermediate',
    weeklyStepPct: 15,
    currentWeek: 1,
    programStartDate: getTodayDateString(),
    soundEnabled: true,
    restSecondsDefault: 45,
    reminderEnabled: false,
    reminderTime: '09:00',
    exercises: DEFAULT_EXERCISES.map((item) => ({ ...item })),
  };
}

export function getDayOfWeekIndex(dateStr = getTodayDateString()): number {
  const parsed = new Date(`${dateStr}T12:00:00`);
  const jsDay = parsed.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return jsDay === 0 ? 7 : jsDay; // 1 = Mon ... 7 = Sun
}

export function getDayFocusLabel(dayOfWeek: number): { title: string; subtitle: string; isRecovery: boolean } {
  const plans: Record<number, { title: string; subtitle: string; isRecovery: boolean }> = {
    1: { title: 'Полный цикл', subtitle: 'Равномерная базовая нагрузка на всё тело', isRecovery: false },
    2: { title: 'Верх и корпус', subtitle: 'Акцент на отжимания и стабилизацию кора', isRecovery: false },
    3: { title: 'Ноги и баланс', subtitle: 'Устойчивый темп в приседаниях и выпадах', isRecovery: false },
    4: { title: 'Силовой темп', subtitle: 'Контроль негативной фазы и чёткий отдых', isRecovery: false },
    5: { title: 'Выносливость', subtitle: 'Плотная сессия с минимальными паузами', isRecovery: false },
    6: { title: 'Контрольный день', subtitle: 'Закрепление объёма текущей недели', isRecovery: false },
    7: { title: 'Восстановление', subtitle: 'Лёгкий тонус или осознанный отдых перед новой неделей', isRecovery: true },
  };
  return plans[dayOfWeek] ?? plans[1];
}

export function calculateExerciseForWeek(
  exercise: ExerciseConfig,
  weekNumber: number,
  level: FitnessLevel,
  weeklyStepPct: WeeklyStepPct,
  dayOfWeek = 1
): ComputedExercise {
  const safeWeek = Math.max(1, Math.min(104, weekNumber));
  const levelMul = LEVEL_MULTIPLIER[level];
  const weekFactor = 1 + (safeWeek - 1) * (weeklyStepPct / 100);
  const recoveryFactor = dayOfWeek === 7 ? 0.6 : 1;

  const setsBonus = dayOfWeek === 7 ? 0 : Math.floor((safeWeek - 1) / 2);
  const targetSets = dayOfWeek === 7
    ? Math.max(2, exercise.baseSets - 1)
    : Math.min(6, exercise.baseSets + setsBonus);

  let targetValue: number;
  if (exercise.type === 'time') {
    const rawSec = exercise.baseValue * levelMul * weekFactor * recoveryFactor;
    targetValue = Math.max(15, Math.round(rawSec / 5) * 5);
  } else {
    const rawReps = exercise.baseValue * levelMul * weekFactor * recoveryFactor;
    targetValue = Math.max(4, Math.round(rawReps));
  }

  const baselineTotal = exercise.baseSets * Math.round(exercise.baseValue * levelMul);
  const currentTotal = targetSets * targetValue;
  const loadDeltaPct = baselineTotal > 0 ? Math.round(((currentTotal - baselineTotal) / baselineTotal) * 100) : 0;

  return {
    ...exercise,
    targetSets,
    targetValue,
    totalTarget: currentTotal,
    loadDeltaPct,
  };
}

export function getWeeklyLoadMultiplierPct(weekNumber: number, weeklyStepPct: WeeklyStepPct): number {
  return Math.round((weekNumber - 1) * weeklyStepPct);
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationHuman(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} сек`;
  if (secs === 0) return `${mins} мин`;
  return `${mins} м ${secs} с`;
}

export function formatRussianDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(parsed);
}

export function calculateStreak(workouts: WorkoutLog[]): number {
  if (workouts.length === 0) return 0;
  const uniqueDates = Array.from(new Set(workouts.map((w) => w.date))).sort((a, b) => (a > b ? -1 : 1));
  const today = getTodayDateString();
  const yesterdayDate = new Date(`${today}T12:00:00`);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;

  if (uniqueDates[0] !== today && uniqueDates[0] !== yesterday) {
    return 0;
  }

  let streak = 1;
  for (let i = 0; i < uniqueDates.length - 1; i++) {
    const curr = new Date(`${uniqueDates[i]}T12:00:00`);
    const next = new Date(`${uniqueDates[i + 1]}T12:00:00`);
    const diffDays = Math.round((curr.getTime() - next.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function getLast28DaysMatrix(workouts: WorkoutLog[]): Array<{
  date: string;
  count: number;
  totalReps: number;
  completionPct: number;
}> {
  const byDate = new Map<string, { count: number; totalReps: number; completionPct: number }>();
  for (const w of workouts) {
    const existing = byDate.get(w.date);
    if (existing) {
      existing.count += 1;
      existing.totalReps += w.totalReps;
      existing.completionPct = Math.max(existing.completionPct, w.completionPct);
    } else {
      byDate.set(w.date, {
        count: 1,
        totalReps: w.totalReps,
        completionPct: w.completionPct,
      });
    }
  }

  const today = new Date(`${getTodayDateString()}T12:00:00`);
  const days: Array<{ date: string; count: number; totalReps: number; completionPct: number }> = [];
  for (let offset = 27; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const entry = byDate.get(key);
    days.push({
      date: key,
      count: entry?.count ?? 0,
      totalReps: entry?.totalReps ?? 0,
      completionPct: entry?.completionPct ?? 0,
    });
  }
  return days;
}
