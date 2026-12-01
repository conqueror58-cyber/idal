import React from 'react';
import { RefreshCw } from 'lucide-react';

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
      message: error.message || 'Beklenmeyen bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Uygulama hatası:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Bir işlem sırasında hata oluştu. Lütfen sayfayı yenileyin.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly =
          'Veritabanı erişim yetkisi hatası oluştu. Oturumunuzu kontrol edip tekrar deneyin.';
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              İşlem Tamamlanamadı
            </h2>
            <p className="text-sm text-slate-600">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
