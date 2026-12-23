import React from 'react';
import { LykheMonogram } from '../brand/LykheLogos';

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  State
> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div className="flex min-h-[40vh] flex-col items-center justify-center px-6 text-center">
          <LykheMonogram className="mb-4 h-9 w-9 text-obsidian" />
          <p className="eyebrow mb-3">Interruption</p>
          <h2 className="font-serif text-3xl text-obsidian">Something went unexpectedly quiet.</h2>
          <p className="mt-3 max-w-md text-sm text-stone">
            Please refresh the page to continue exploring the LYKHÉ collection.
          </p>
          <button onClick={() => window.location.reload()} className="btn-primary mt-6">
            Reload Experience
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
