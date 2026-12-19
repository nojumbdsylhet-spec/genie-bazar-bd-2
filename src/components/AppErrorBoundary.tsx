import { Component, type ErrorInfo, type ReactNode } from 'react';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[GENIE BAZAR ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-white text-[#003B24] p-6 text-center">
          <div className="max-w-md w-full rounded-2xl border border-[#003B24]/15 bg-[#EAF7E8]/40 p-6 space-y-3">
            <h1 className="font-display text-xl font-bold text-[#003B24]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#003B24]/75 leading-relaxed">
              পেজটি লোড করতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-lg bg-[#008A2E] text-white text-sm font-semibold hover:bg-[#003B24] transition-colors cursor-pointer"
            >
              Reload GENIE BAZAR
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
