import { Activity, BarChart3, CalendarRange, Timer } from 'lucide-react';
import { User } from 'firebase/auth';
import { NavTab } from '../types/workout';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Activity }> = [
  { id: 'workout', label: 'Тренировка', icon: Activity },
  { id: 'timer', label: 'Таймер', icon: Timer },
  { id: 'program', label: 'Программа', icon: CalendarRange },
  { id: 'stats', label: 'Статистика', icon: BarChart3 },
];

export function TopBar({
  activeTab,
  onSelectTab,
  user,
  authReady,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  return (
    <>
      <header className="sticky top-0 z-30 bg-[#0B0D10]/90 backdrop-blur-md border-b border-white/[0.07]">
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onSelectTab('workout')}
            className="font-display text-lg font-bold tracking-[0.06em] text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8F135] rounded"
          >
            KINETA
          </button>

          <nav aria-label="Основная навигация" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8F135] rounded ${
                    isActive ? 'text-white' : 'text-[#8B95A5] hover:text-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#C8F135]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            {!authReady ? (
              <div className="h-9 w-24 rounded-lg bg-white/[0.05] animate-pulse" />
            ) : user ? (
              <button
                type="button"
                onClick={onSignOut}
                title={user.email ?? 'Выйти из аккаунта'}
                className="px-4 py-2 rounded-lg border border-white/10 bg-[#12151B] hover:border-white/25 text-xs font-medium text-[#E2E8F0] transition-colors whitespace-nowrap shrink-0 max-w-[180px] truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8F135]"
              >
                {user.displayName ? `${user.displayName.split(' ')[0]} · Выйти` : 'Выйти'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 rounded-lg bg-[#C8F135] hover:bg-[#d5f759] text-[#0B0D10] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8F135]"
              >
                Войти через Google
              </button>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Мобильная навигация"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0D10]/95 backdrop-blur-md border-t border-white/[0.08]"
      >
        <div className="grid grid-cols-4 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors cursor-pointer ${
                  isActive ? 'text-[#C8F135]' : 'text-[#8B95A5] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={1.8} />
                <span className="text-[11px] font-medium mt-1 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
