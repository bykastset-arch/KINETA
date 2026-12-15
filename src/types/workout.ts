export type ExerciseType = 'reps' | 'time';

export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';

export type WeeklyStepPct = 10 | 15 | 20;

export type NavTab = 'workout' | 'timer' | 'program' | 'stats';

export interface ExerciseConfig {
  id: string;
  name: string;
  muscleGroup: string;
  type: ExerciseType;
  baseSets: number;
  baseValue: number;
  restSeconds: number;
  enabled: boolean;
}

export interface ComputedExercise extends ExerciseConfig {
  targetSets: number;
  targetValue: number;
  totalTarget: number;
  loadDeltaPct: number;
}

export interface WorkoutExerciseLog {
  id: string;
  name: string;
  type: ExerciseType;
  targetSets: number;
  completedSets: number;
  targetValue: number;
  completedTotal: number;
}

export interface WorkoutLog {
  docId: string;
  ownerId: string;
  date: string;
  weekNumber: number;
  dayOfWeek: number;
  durationSeconds: number;
  totalReps: number;
  totalHoldSeconds: number;
  completionPct: number;
  exercises: WorkoutExerciseLog[];
  notes: string;
  createdAtMs: number;
}

export interface UserProfile {
  ownerId: string;
  level: FitnessLevel;
  weeklyStepPct: WeeklyStepPct;
  currentWeek: number;
  programStartDate: string;
  soundEnabled: boolean;
  restSecondsDefault: number;
  reminderEnabled: boolean;
  reminderTime: string;
  exercises: ExerciseConfig[];
}
