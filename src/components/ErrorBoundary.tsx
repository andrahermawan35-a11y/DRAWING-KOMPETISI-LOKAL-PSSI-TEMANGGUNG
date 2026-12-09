import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendlyMsg = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error) {
          friendlyMsg = `${parsed.error} (${parsed.operationType} · ${parsed.path || 'database'})`;
        }
      } catch {
        // plain text error
      }

      return (
        <div className="min-h-screen bg-[#0B0708] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#190F12] rounded-2xl border border-[#521824] p-7 shadow-xl text-center">
            <div className="w-14 h-14 rounded-xl bg-[#4A0B17] text-[#FF6B81] flex items-center justify-center mx-auto mb-4 border border-[#9E142C]">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-white mb-2">Terjadi Gangguan Sistem</h2>
            <p className="text-[15px] text-[#E6CFD4] mb-6 break-words">{friendlyMsg}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#9E142C] to-[#4A0B17] text-white text-[15px] font-semibold hover:from-[#B81934] hover:to-[#630E1F] transition-colors cursor-pointer border border-[#D43F57]/40"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
