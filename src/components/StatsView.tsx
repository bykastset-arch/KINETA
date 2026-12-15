import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import {
  calculateExerciseForWeek,
  calculateStreak,
  formatDurationHuman,
  formatRussianDate,
  getLast28DaysMatrix,
  getWeeklyLoadMultiplierPct,
} from '../lib/progression';
import { UserProfile, WorkoutLog } from '../types/workout';

interface StatsViewProps {
  profile: UserProfile;
  workouts: WorkoutLog[];
  onDeleteWorkout: (docId: string) => Promise<void>;
  onGoToWorkout: () => void;
}

export function StatsView({
  profile,
  workouts,
  onDeleteWorkout,
  onGoToWorkout,
}: StatsViewProps) {
  const streak = useMemo(() => calculateStreak(workouts), [workouts]);
  const matrix28 = useMemo(() => getLast28DaysMatrix(workouts), [workouts]);
  const currentBoost = getWeeklyLoadMultiplierPct(profile.currentWeek, profile.weeklyStepPct);

  const totals = useMemo(() => {
    let reps = 0;
    let holdSec = 0;
    let durationSec = 0;
    const byExercise = new Map<string, { name: string; type: 'reps' | 'time'; total: number }>();

    for (const w of workouts) {
      reps += w.totalReps;
      holdSec += w.totalHoldSeconds;
      durationSec += w.durationSeconds;
      for (const ex of w.exercises) {
        const prev = byExercise.get(ex.id);
        if (prev) {
          prev.total += ex.completedTotal;
        } else {
          byExercise.set(ex.id, {
            name: ex.name,
            type: ex.type,
            total: ex.completedTotal,
          });
        }
      }
    }

    return {
      sessions: workouts.length,
      reps,
      holdSec,
      durationSec,
      exercises: Array.from(byExercise.values()).sort((a, b) => b.total - a.total),
    };
  }, [workouts]);

  // Weekly Chart Data (Weeks 1..max(6, currentWeek))
  const weeklySeries = useMemo(() => {
    const maxWeek = Math.max(6, profile.currentWeek, ...workouts.map((w) => w.weekNumber));
    const startWeek = Math.max(1, maxWeek - 7);
    const items: Array<{
      week: number;
      actualReps: number;
      plannedDailyReps: number;
      sessions: number;
    }> = [];

    for (let w = startWeek; w <= maxWeek; w++) {
      const weekLogs = workouts.filter((log) => log.weekNumber === w);
      const actualReps = weekLogs.reduce((acc, item) => acc + item.totalReps, 0);
      const plannedDailyReps = profile.exercises
        .filter((e) => e.enabled && e.type === 'reps')
        .reduce(
          (acc, ex) =>
            acc +
            calculateExerciseForWeek(ex, w, profile.level, profile.weeklyStepPct, 1).totalTarget,
          0
        );

      items.push({
        week: w,
        actualReps,
        plannedDailyReps,
        sessions: weekLogs.length,
      });
    }

    return items;
  }, [workouts, profile]);

  const maxWeeklyReps = Math.max(
    100,
    ...weeklySeries.map((s) => Math.max(s.actualReps, s.plannedDailyReps * 3))
  );

  const maxExerciseReps = Math.max(
    1,
    ...totals.exercises.filter((e) => e.type === 'reps').map((e) => e.total)
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="pb-6 border-b border-white/[0.07] space-y-2">
        <div className="text-xs font-medium text-[#8B95A5]">
          Прогресс · Неделя {profile.currentWeek} · +{currentBoost}% нагрузки к базе
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-white">
          Статистика и динамика
        </h1>
      </section>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Текущая серия</div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">
            {streak} дн.
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            Всего сессий: {totals.sessions}
          </div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Всего повторений</div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">
            {totals.reps.toLocaleString('ru-RU')}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Суммарный объём</div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Время в тренировках</div>
          <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">
            {Math.round(totals.durationSec / 60)} мин
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            Планка: {totals.holdSec} сек
          </div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-xl p-5">
          <div className="text-xs text-[#8B95A5]">Уровень нагрузки</div>
          <div className="mt-2 font-display text-2xl font-semibold text-[#C8F135] tabular-nums">
            +{currentBoost}%
          </div>
          <div className="mt-1 text-xs text-[#64748B] tabular-nums">
            Неделя {profile.currentWeek} · Шаг +{profile.weeklyStepPct}%
          </div>
        </div>
      </div>

      {workouts.length === 0 ? (
        <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl p-10 text-center space-y-4">
          <h2 className="font-display text-xl font-semibold text-white">
            Статистика начнёт формироваться после первой тренировки
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-md mx-auto">
            Выполните подходы в разделе «Тренировка» и нажмите «Завершить и сохранить», чтобы увидеть графики объёма и календарь активности.
          </p>
          <button
            type="button"
            onClick={onGoToWorkout}
            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-sm font-semibold cursor-pointer"
          >
            Перейти к тренировке
          </button>
        </section>
      ) : (
        <>
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Weekly Volume SVG Bar Chart */}
            <section className="lg:col-span-7 bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Объём повторений по неделям
                  </h2>
                  <p className="text-xs text-[#8B95A5] mt-0.5">
                    Выполненные повторения (столбцы) и плановый рост нагрузки
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <div className="grid grid-cols-8 gap-2 sm:gap-3 items-end h-48">
                  {weeklySeries.map((item) => {
                    const barHeightPct = Math.max(
                      item.actualReps > 0 ? 8 : 2,
                      Math.round((item.actualReps / maxWeeklyReps) * 100)
                    );
                    const isCurrent = item.week === profile.currentWeek;

                    return (
                      <div key={item.week} className="flex flex-col items-center h-full justify-end gap-2">
                        <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                          {item.actualReps > 0 ? item.actualReps : '—'}
                        </span>
                        <div className="w-full flex-1 flex items-end">
                          <div
                            title={`Неделя ${item.week}: ${item.actualReps} повт. (${item.sessions} трен.)`}
                            style={{ height: `${barHeightPct}%` }}
                            className={`w-full rounded-t-md transition-all ${
                              item.actualReps === 0
                                ? 'bg-white/[0.05]'
                                : isCurrent
                                  ? 'bg-[#C8F135]'
                                  : 'bg-white/30 hover:bg-white/45'
                            }`}
                          />
                        </div>
                        <span
                          className={`font-mono-tabular text-[11px] ${
                            isCurrent ? 'text-[#C8F135] font-semibold' : 'text-[#64748B]'
                          }`}
                        >
                          Н{item.week}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 28-Day Activity Matrix */}
            <section className="lg:col-span-5 bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 space-y-5 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Регулярность за 28 дней
                </h2>
                <p className="text-xs text-[#8B95A5] mt-0.5">
                  Каждая ячейка соответствует одному дню месяца
                </p>
              </div>

              <div className="grid grid-cols-7 gap-2">
                {matrix28.map((day) => {
                  let cellClass = 'bg-[#181C24] border-white/[0.05] text-[#64748B]';
                  if (day.count > 0 && day.completionPct >= 80) {
                    cellClass = 'bg-[#C8F135] border-[#C8F135] text-[#0B0D10] font-semibold';
                  } else if (day.count > 0) {
                    cellClass = 'bg-[#C8F135]/40 border-[#C8F135]/50 text-white';
                  }

                  const dayNum = Number(day.date.slice(8, 10));

                  return (
                    <div
                      key={day.date}
                      title={`${formatRussianDate(day.date)}: ${
                        day.count > 0 ? `${day.totalReps} повт. (${day.completionPct}%)` : 'Нет записи'
                      }`}
                      className={`aspect-square rounded-lg border flex items-center justify-center font-mono-tabular text-[11px] ${cellClass}`}
                    >
                      {dayNum}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-[#64748B] pt-2 border-t border-white/[0.06]">
                <span>Отдых / пропуск</span>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#181C24] border border-white/10 inline-block" />
                  <span className="w-3 h-3 rounded-sm bg-[#C8F135]/40 inline-block" />
                  <span className="w-3 h-3 rounded-sm bg-[#C8F135] inline-block" />
                  <span className="text-[#CBD5E1]">100% плана</span>
                </div>
              </div>
            </section>
          </div>

          {/* Exercise Breakdown */}
          {totals.exercises.length > 0 && (
            <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 space-y-5">
              <h2 className="font-display text-base font-semibold text-white">
                Накопленный объём по упражнениям
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                {totals.exercises.map((ex) => {
                  const pct =
                    ex.type === 'reps'
                      ? Math.max(6, Math.round((ex.total / maxExerciseReps) * 100))
                      : Math.min(100, Math.max(10, Math.round((ex.total / Math.max(60, totals.holdSec)) * 100)));
                  return (
                    <div key={ex.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-white font-medium">{ex.name}</span>
                        <span className="font-mono-tabular text-xs text-[#CBD5E1]">
                          {ex.total.toLocaleString('ru-RU')} {ex.type === 'time' ? 'сек' : 'повт.'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#181C24] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full rounded-full bg-[#C8F135]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* History Log */}
          <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.07]">
              <h2 className="font-display text-base font-semibold text-white">
                История тренировок
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] text-xs text-[#8B95A5]">
                    <th className="py-3 px-6 font-medium">Дата</th>
                    <th className="py-3 px-4 font-medium">Неделя</th>
                    <th className="py-3 px-4 font-medium text-right">Повторения</th>
                    <th className="py-3 px-4 font-medium text-right">Планка</th>
                    <th className="py-3 px-4 font-medium text-right">Время</th>
                    <th className="py-3 px-4 font-medium text-right">План</th>
                    <th className="py-3 px-4 font-medium text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {workouts.slice(0, 20).map((log) => (
                    <tr key={log.docId} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-6 text-white whitespace-nowrap">
                        <div>{formatRussianDate(log.date)}</div>
                        {log.notes && (
                          <div className="text-xs text-[#64748B] truncate max-w-[220px]">
                            {log.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#CBD5E1] tabular-nums whitespace-nowrap">
                        Неделя {log.weekNumber}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-white whitespace-nowrap">
                        {log.totalReps}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-[#CBD5E1] whitespace-nowrap">
                        {log.totalHoldSeconds} с
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-[#CBD5E1] whitespace-nowrap">
                        {formatDurationHuman(log.durationSeconds)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-[#C8F135] whitespace-nowrap">
                        {log.completionPct}%
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteWorkout(log.docId)}
                          aria-label={`Удалить тренировку от ${log.date}`}
                          className="w-8 h-8 rounded-lg text-[#64748B] hover:text-red-400 hover:bg-white/[0.05] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
