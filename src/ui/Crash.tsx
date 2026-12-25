import { Component } from 'react';
import type { ReactNode } from 'react';

/** Catches a broken screen, or a part of the app that a newer release has replaced, so nobody is left with a blank page. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="nothing" role="alert" style={{ padding: 24 }}>
        <h2>This page stopped working</h2>
        <p>Your files are safe in your repo. Loading the page again usually fixes it.</p>
        <div><button type="button" className="pill ink" onClick={() => window.location.reload()}>Load again</button></div>
      </main>
    );
  }
}
