import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  private readonly startAgain = () => {
    try {
      localStorage.clear();
    } catch {
      // With storage blocked there is nothing saved to clear.
    }
    location.reload();
  };

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="welcome">
        <h1>Something went wrong</h1>
        <p className="lede">Reloading usually fixes it. If it keeps happening, start again: this forgets your saved place and settings.</p>
        <p className="row">
          <button type="button" className="primary" onClick={() => location.reload()}>Reload</button>
          <button type="button" onClick={this.startAgain}>Start again</button>
        </p>
      </main>
    );
  }
}
