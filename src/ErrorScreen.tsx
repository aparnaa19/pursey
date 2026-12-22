import { Component, type ReactNode } from 'react';

export class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean; reason: string }> {
  state = { failed: false, reason: '' };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, reason: String(error).slice(0, 200) };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app error">
        <h1>Something went wrong</h1>
        <p>
          The app could not open your saved data. Close it and open it again. If you are using a
          private or incognito window, open the app in a normal one.
        </p>
        <button className="button" onClick={() => location.reload()}>
          Try again
        </button>
        <p className="hint">Reason: {this.state.reason}</p>
      </main>
    );
  }
}
