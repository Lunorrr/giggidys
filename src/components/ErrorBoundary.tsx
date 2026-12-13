import React from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';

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
    let readable = error.message || 'Unexpected runtime error';
    try {
      const parsed = JSON.parse(readable) as { error?: string; path?: string };
      if (parsed && parsed.error) {
        readable = parsed.path
          ? `Permission or network error at ${parsed.path}: ${parsed.error}`
          : parsed.error;
      }
    } catch {
      // plain string error
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="lux-ambient-canvas min-h-screen w-full flex items-center justify-center p-6">
          <div className="lux-card w-full max-w-[460px] rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#F5F8FF]">
                  Application Recovery
                </h2>
                <p className="text-xs text-[#938eb0]">
                  A runtime or database permission exception occurred.
                </p>
              </div>
            </div>

            <p className="rounded-xl p-3 bg-black/50 border border-white/[0.08] text-xs font-mono-tabular text-[#c4bee0] break-words">
              {this.state.message}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="lux-btn-ghost rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Reload Portal</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
