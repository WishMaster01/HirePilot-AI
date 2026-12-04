import React from "react";

export default class AppErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    // Keep diagnostics useful without exposing exception details to users.
    console.error("Application view failed", {
      error,
      componentStack: info.componentStack,
    });
  }

  retry = () => this.setState({ failed: false });

  render() {
    if (this.state.failed) {
      return (
        <main className="page-shell flex min-h-screen items-center justify-center p-6">
          <section className="surface-card w-full max-w-lg p-6" role="alert">
            <h1 className="text-xl font-bold text-slate-950">
              This page could not be displayed
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              A temporary display error interrupted this view. Reload the page
              to try again.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button className="btn-primary px-4 py-2" onClick={this.retry}>
                Try this page again
              </button>
              <button
                className="btn-secondary px-4 py-2"
                onClick={() => window.location.reload()}
              >
                Reload page
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
