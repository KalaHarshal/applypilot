import { Component, type ReactNode } from "react";

export class PageBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section role="alert" className="card">
        <h1>This page could not open</h1>
        <p>
          Saved records are still in the workspace. Unsaved changes on this page
          may have been lost. Retry or open another section.
        </p>
        <button
          className="primary"
          onClick={() => this.setState({ failed: false })}
        >
          Retry page
        </button>
      </section>
    );
  }
}
