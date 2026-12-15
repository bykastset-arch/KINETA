import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Произошла непредвиденная ошибка',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0D10] text-[#F2F4F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#12151B] border border-white/10 rounded-xl p-8 space-y-5">
            <h2 className="text-xl font-semibold text-white">Ошибка синхронизации</h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Не удалось загрузить или сохранить данные. Проверьте подключение и повторите попытку.
            </p>
            <div className="text-xs font-mono-tabular text-[#64748B] bg-[#0B0D10] border border-white/5 rounded-lg p-3 break-words max-h-32 overflow-y-auto">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#C8F135] text-[#0B0D10] text-sm font-semibold hover:bg-[#d5f759] transition-colors cursor-pointer"
            >
              Перезагрузить
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
