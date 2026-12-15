import { useRef, useState } from 'react';
import { Bell, Download, Minus, Plus, Trash2, Upload } from 'lucide-react';
import {
  calculateExerciseForWeek,
  getTodayDateString,
  LEVEL_LABELS,
} from '../lib/progression';
import {
  ExerciseConfig,
  ExerciseType,
  FitnessLevel,
  UserProfile,
  WeeklyStepPct,
} from '../types/workout';

interface ProgramViewProps {
  profile: UserProfile;
  notificationPermission: NotificationPermission | 'unsupported';
  onRequestNotificationPermission: () => Promise<void>;
  onTestNotification: () => void;
  onUpdateProfile: (next: UserProfile) => Promise<void>;
  onExportBackup: () => string;
  onImportBackup: (rawJson: string) => Promise<{ ok: boolean; message: string }>;
}

const PREVIEW_WEEKS = [1, 2, 3, 4, 6, 8];

export function ProgramView({
  profile,
  notificationPermission,
  onRequestNotificationPermission,
  onTestNotification,
  onUpdateProfile,
  onExportBackup,
  onImportBackup,
}: ProgramViewProps) {
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState('');
  const [newType, setNewType] = useState<ExerciseType>('reps');
  const [newBaseSets, setNewBaseSets] = useState(3);
  const [newBaseValue, setNewBaseValue] = useState(12);
  const [formError, setFormError] = useState<string | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const setLevel = (level: FitnessLevel) => {
    void onUpdateProfile({ ...profile, level });
  };

  const setStepPct = (weeklyStepPct: WeeklyStepPct) => {
    void onUpdateProfile({ ...profile, weeklyStepPct });
  };

  const setCurrentWeek = (week: number) => {
    const safe = Math.max(1, Math.min(104, week));
    void onUpdateProfile({ ...profile, currentWeek: safe });
  };

  const toggleExercise = (id: string) => {
    const enabledCount = profile.exercises.filter((e) => e.enabled).length;
    const target = profile.exercises.find((e) => e.id === id);
    if (target?.enabled && enabledCount <= 1) return;

    const updated = profile.exercises.map((ex) =>
      ex.id === id ? { ...ex, enabled: !ex.enabled } : ex
    );
    void onUpdateProfile({ ...profile, exercises: updated });
  };

  const adjustBaseValue = (id: string, delta: number) => {
    const updated = profile.exercises.map((ex) => {
      if (ex.id !== id) return ex;
      const step = ex.type === 'time' ? 5 * delta : delta;
      return {
        ...ex,
        baseValue: Math.max(ex.type === 'time' ? 15 : 4, Math.min(200, ex.baseValue + step)),
      };
    });
    void onUpdateProfile({ ...profile, exercises: updated });
  };

  const adjustBaseSets = (id: string, delta: number) => {
    const updated = profile.exercises.map((ex) =>
      ex.id === id
        ? { ...ex, baseSets: Math.max(1, Math.min(6, ex.baseSets + delta)) }
        : ex
    );
    void onUpdateProfile({ ...profile, exercises: updated });
  };

  const removeExercise = (id: string) => {
    if (profile.exercises.length <= 1) return;
    const remaining = profile.exercises.filter((ex) => ex.id !== id);
    if (!remaining.some((ex) => ex.enabled)) {
      remaining[0] = { ...remaining[0], enabled: true };
    }
    void onUpdateProfile({ ...profile, exercises: remaining });
  };

  const handleAddExercise = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Введите название упражнения');
      return;
    }
    if (profile.exercises.length >= 15) {
      setFormError('Достигнут лимит в 15 упражнений');
      return;
    }

    const slug = `custom_${Date.now().toString(36)}`;
    const nextItem: ExerciseConfig = {
      id: slug,
      name: trimmed.slice(0, 80),
      muscleGroup: (newMuscle.trim() || 'Общая нагрузка').slice(0, 60),
      type: newType,
      baseSets: Math.max(1, Math.min(6, newBaseSets)),
      baseValue: Math.max(newType === 'time' ? 15 : 4, Math.min(200, newBaseValue)),
      restSeconds: profile.restSecondsDefault,
      enabled: true,
    };

    void onUpdateProfile({
      ...profile,
      exercises: [...profile.exercises, nextItem],
    });
    setNewName('');
    setNewMuscle('');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/[0.07]">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium text-[#8B95A5]">
            Прогрессивная перегрузка · Авторасчёт по неделям
          </div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-white">
            Программа и нагрузка
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Настройте темп роста нагрузки на каждую неделю, выберите уровень подготовки и отредактируйте базовый комплекс.
          </p>
        </div>

        {/* Active Week Control */}
        <div className="bg-[#12151B] border border-white/[0.08] rounded-xl px-4 py-3 flex items-center gap-4 shrink-0">
          <div>
            <div className="text-[11px] text-[#8B95A5]">Активная неделя</div>
            <div className="font-display text-lg font-semibold text-white tabular-nums">
              Неделя {profile.currentWeek}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentWeek(profile.currentWeek - 1)}
              aria-label="Предыдущая неделя"
              className="w-10 h-10 rounded-lg bg-[#181C24] border border-white/10 hover:border-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentWeek(profile.currentWeek + 1)}
              aria-label="Следующая неделя"
              className="w-10 h-10 rounded-lg bg-[#C8F135] text-[#0B0D10] hover:bg-[#d5f759] flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Calibration Controls */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">Уровень подготовки</h2>
            <p className="text-xs text-[#8B95A5] mt-1">
              Масштабирует стартовое количество повторений и длительность планки.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[#0B0D10] border border-white/[0.06]">
            {(['beginner', 'intermediate', 'advanced'] as FitnessLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevel(lvl)}
                className={`min-h-[42px] px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  profile.level === lvl
                    ? 'bg-[#C8F135] text-[#0B0D10]'
                    : 'text-[#8B95A5] hover:text-white'
                }`}
              >
                {LEVEL_LABELS[lvl]}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Еженедельный прирост нагрузки
            </h2>
            <p className="text-xs text-[#8B95A5] mt-1">
              На сколько процентов увеличивается нагрузка с каждой новой неделей.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[#0B0D10] border border-white/[0.06]">
            {([10, 15, 20] as WeeklyStepPct[]).map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setStepPct(pct)}
                className={`min-h-[42px] px-3 py-2 rounded-md font-mono-tabular text-xs font-medium transition-colors cursor-pointer ${
                  profile.weeklyStepPct === pct
                    ? 'bg-[#C8F135] text-[#0B0D10]'
                    : 'text-[#8B95A5] hover:text-white'
                }`}
              >
                +{pct}% / нед
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Notifications & General Settings */}
      <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              Уведомления и настройки
            </h2>
            <p className="text-xs text-[#8B95A5]">
              Укажите время ежедневного старта тренировки — приложение напомнит сигналом и уведомлением.
            </p>
          </div>

          <button
            type="button"
            onClick={onTestNotification}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-xs font-medium text-[#CBD5E1] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5 text-[#C8F135]" />
            <span>Проверить уведомление</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          {/* Enable Reminder Toggle */}
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#0B0D10] border border-white/[0.06]">
            <div>
              <div className="text-sm font-medium text-white">Напоминания</div>
              <div className="text-xs text-[#64748B] mt-0.5">
                {profile.reminderEnabled ? 'Включены ежедневно' : 'Отключены'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile.reminderEnabled}
              aria-label="Включить ежедневные напоминания о тренировке"
              onClick={() => {
                const nextEnabled = !profile.reminderEnabled;
                if (nextEnabled && notificationPermission === 'default') {
                  void onRequestNotificationPermission();
                }
                void onUpdateProfile({
                  ...profile,
                  reminderEnabled: nextEnabled,
                });
              }}
              className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 cursor-pointer ${
                profile.reminderEnabled ? 'bg-[#C8F135]' : 'bg-[#262B36]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[#0B0D10] transition-transform ${
                  profile.reminderEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Start Time Picker */}
          <div className="p-4 rounded-xl bg-[#0B0D10] border border-white/[0.06] flex items-center justify-between gap-4">
            <div>
              <label htmlFor="reminder-time-input" className="text-sm font-medium text-white block">
                Время начала
              </label>
              <span className="text-xs text-[#64748B]">24-часовой формат</span>
            </div>
            <input
              id="reminder-time-input"
              type="time"
              value={profile.reminderTime}
              onChange={(e) => {
                const val = e.target.value;
                if (/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(val)) {
                  void onUpdateProfile({ ...profile, reminderTime: val });
                }
              }}
              className="h-11 px-3 rounded-lg bg-[#12151B] border border-white/10 focus:border-[#C8F135]/60 font-mono-tabular text-sm text-white [color-scheme:dark] focus:outline-none"
            />
          </div>

          {/* Sound & Default Rest */}
          <div className="p-4 rounded-xl bg-[#0B0D10] border border-white/[0.06] flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Пауза по умолчанию</div>
              <div className="text-xs text-[#64748B]">Отдых между подходами</div>
            </div>
            <select
              aria-label="Время отдыха по умолчанию"
              value={profile.restSecondsDefault}
              onChange={(e) =>
                void onUpdateProfile({
                  ...profile,
                  restSecondsDefault: Number(e.target.value),
                })
              }
              className="h-11 px-3 rounded-lg bg-[#12151B] border border-white/10 focus:border-[#C8F135]/60 font-mono-tabular text-sm text-white focus:outline-none"
            >
              <option value={30}>30 сек</option>
              <option value={45}>45 сек</option>
              <option value={60}>60 сек</option>
              <option value={90}>90 сек</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#8B95A5]">
          <span>
            {notificationPermission === 'granted'
              ? `Системные уведомления браузера разрешены · Старт в ${profile.reminderTime}`
              : notificationPermission === 'denied'
                ? `Уведомления в браузере запрещены — напоминание откроется внутри приложения в ${profile.reminderTime}`
                : notificationPermission === 'default'
                  ? 'Для показа уведомлений при свёрнутой вкладке разрешите их в браузере'
                  : `Напоминание сработает внутри приложения со звуковым сигналом в ${profile.reminderTime}`}
          </span>

          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={() => void onRequestNotificationPermission()}
              className="text-xs font-semibold text-[#C8F135] hover:underline cursor-pointer"
            >
              Разрешить уведомления в браузере
            </button>
          )}
        </div>

        <div className="pt-5 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-sm font-medium text-white">Резервная копия прогресса</div>
            <div className="text-xs text-[#64748B]">
              {backupStatus || 'Экспортируйте или восстановите историю тренировок и текущую неделю.'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const json = onExportBackup();
                const blob = new Blob([json], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `kineta-backup-${getTodayDateString()}.json`;
                a.click();
                URL.revokeObjectURL(url);
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(json).catch(() => {});
                }
                setBackupStatus('Резервная копия сохранена (JSON)');
              }}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-xs font-medium text-[#CBD5E1] flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#C8F135]" />
              <span>Экспорт</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then(async (content) => {
                  const res = await onImportBackup(content);
                  setBackupStatus(res.message);
                });
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-white/10 bg-[#181C24] hover:border-white/25 text-xs font-medium text-[#CBD5E1] flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#C8F135]" />
              <span>Импорт</span>
            </button>
          </div>
        </div>
      </section>

      {/* Weekly Progression Roadmap Table */}
      <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white">
            Карта роста нагрузки (Недели 1–8)
          </h2>
          <span className="text-xs text-[#8B95A5]">
            Каждые 2 недели добавляется +1 рабочий подход
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-xs text-[#8B95A5]">
                <th className="py-3.5 px-6 font-medium">Упражнение</th>
                {PREVIEW_WEEKS.map((w) => (
                  <th
                    key={w}
                    className={`py-3.5 px-4 font-medium text-right tabular-nums whitespace-nowrap ${
                      w === profile.currentWeek ? 'text-[#C8F135]' : ''
                    }`}
                  >
                    Неделя {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {profile.exercises
                .filter((ex) => ex.enabled)
                .map((ex) => (
                  <tr key={ex.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3.5 px-6 font-medium text-white whitespace-nowrap">
                      {ex.name}
                    </td>
                    {PREVIEW_WEEKS.map((w) => {
                      const comp = calculateExerciseForWeek(
                        ex,
                        w,
                        profile.level,
                        profile.weeklyStepPct,
                        1
                      );
                      const unit = ex.type === 'time' ? 'с' : '';
                      return (
                        <td
                          key={w}
                          className={`py-3.5 px-4 text-right font-mono-tabular whitespace-nowrap ${
                            w === profile.currentWeek
                              ? 'text-[#C8F135] font-semibold'
                              : 'text-[#CBD5E1]'
                          }`}
                        >
                          {comp.targetSets}×{comp.targetValue}
                          {unit}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Exercise Base Editor */}
      <section className="bg-[#12151B] border border-white/[0.07] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.07]">
          <h2 className="font-display text-base font-semibold text-white">
            Состав и базовая нагрузка (Неделя 1)
          </h2>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {profile.exercises.map((ex) => (
            <div
              key={ex.id}
              className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleExercise(ex.id)}
                  aria-label={`Включить или отключить ${ex.name}`}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                    ex.enabled ? 'bg-[#C8F135]' : 'bg-[#262B36]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[#0B0D10] transition-transform ${
                      ex.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <div className="min-w-0">
                  <div
                    className={`text-sm font-medium truncate ${
                      ex.enabled ? 'text-white' : 'text-[#64748B] line-through'
                    }`}
                  >
                    {ex.name}
                  </div>
                  <div className="text-xs text-[#64748B] truncate">{ex.muscleGroup}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pl-14 md:pl-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#8B95A5]">Подходы</span>
                  <button
                    type="button"
                    onClick={() => adjustBaseSets(ex.id, -1)}
                    className="w-9 h-9 rounded-lg bg-[#181C24] border border-white/10 text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-6 text-center font-mono-tabular text-xs text-white">
                    {ex.baseSets}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustBaseSets(ex.id, 1)}
                    className="w-9 h-9 rounded-lg bg-[#181C24] border border-white/10 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#8B95A5]">
                    {ex.type === 'time' ? 'Сек' : 'Повт.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustBaseValue(ex.id, -1)}
                    className="w-9 h-9 rounded-lg bg-[#181C24] border border-white/10 text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-mono-tabular text-xs text-white">
                    {ex.baseValue}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustBaseValue(ex.id, 1)}
                    className="w-9 h-9 rounded-lg bg-[#181C24] border border-white/10 text-white cursor-pointer"
                  >
                    +
                  </button>
                </div>

                {profile.exercises.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeExercise(ex.id)}
                    aria-label={`Удалить ${ex.name}`}
                    className="w-9 h-9 rounded-lg text-[#64748B] hover:text-red-400 hover:bg-white/[0.04] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Add Custom Exercise */}
        <form
          onSubmit={handleAddExercise}
          className="p-6 border-t border-white/[0.07] bg-[#0F1217] grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4 space-y-1.5">
            <label className="text-xs text-[#8B95A5] block">Новое упражнение</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={80}
              placeholder="Например: Подтягивания"
              className="w-full h-11 bg-[#0B0D10] border border-white/10 rounded-lg px-3.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#C8F135]/60 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="text-xs text-[#8B95A5] block">Мышцы</label>
            <input
              type="text"
              value={newMuscle}
              onChange={(e) => setNewMuscle(e.target.value)}
              maxLength={60}
              placeholder="Спина · Бицепс"
              className="w-full h-11 bg-[#0B0D10] border border-white/10 rounded-lg px-3.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#C8F135]/60 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs text-[#8B95A5] block">Тип</label>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as ExerciseType)}
              className="w-full h-11 bg-[#0B0D10] border border-white/10 rounded-lg px-3 text-sm text-white focus:border-[#C8F135]/60 focus:outline-none"
            >
              <option value="reps">Повторения</option>
              <option value="time">Время (сек)</option>
            </select>
          </div>

          <div className="md:col-span-1 space-y-1.5">
            <label className="text-xs text-[#8B95A5] block">Сеты</label>
            <input
              type="number"
              min={1}
              max={6}
              value={newBaseSets}
              onChange={(e) => setNewBaseSets(Number(e.target.value) || 3)}
              className="w-full h-11 bg-[#0B0D10] border border-white/10 rounded-lg px-2.5 text-sm font-mono-tabular text-white focus:border-[#C8F135]/60 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2 flex items-end gap-2">
            <div className="flex-1 space-y-1.5">
              <label className="text-xs text-[#8B95A5] block">
                {newType === 'time' ? 'Сек' : 'Повт.'}
              </label>
              <input
                type="number"
                min={newType === 'time' ? 15 : 4}
                max={200}
                value={newBaseValue}
                onChange={(e) => setNewBaseValue(Number(e.target.value) || 10)}
                className="w-full h-11 bg-[#0B0D10] border border-white/10 rounded-lg px-2.5 text-sm font-mono-tabular text-white focus:border-[#C8F135]/60 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="h-11 px-4 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              Добавить
            </button>
          </div>

          {formError && (
            <div className="md:col-span-12 text-xs text-red-400">{formError}</div>
          )}
        </form>
      </section>
    </div>
  );
}
