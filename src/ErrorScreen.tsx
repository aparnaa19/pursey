import { Component, type ReactNode } from 'react';

export class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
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
      </main>
    );
  }
}
