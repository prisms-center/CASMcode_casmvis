// What the app shows when a render throws.
//
// Without one of these a single bad render takes the whole page down: react
// unmounts the tree to the root and leaves a blank white document, with the
// reason only in the console. Nothing on screen says what happened or offers a
// way back, so it reads as the page having quietly stopped -- which is how a
// crash in the prim view was reported, as "the page clears and does not
// reload".
//
// It is deliberately plain. A view that is only reached when something has
// already gone wrong is not the place for anything that can itself go wrong,
// so it uses no theme, no context, and no MUI: a thrown error inside the
// fallback would take the root down again, this time with nothing left to
// catch it.

import {Component, ErrorInfo, ReactNode} from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  // The message to show, or null while nothing has gone wrong.
  message: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {message: null};

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      message: error instanceof Error ? error.message : String(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The stack is worth more than the message and does not belong on screen.
    console.error("Unhandled error while rendering:", error, info.componentStack);
  }

  render() {
    if (this.state.message === null) {
      return this.props.children;
    }
    return (
      <div
        style={{
          padding: "48px 32px",
          fontFamily: '"Roboto Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 13,
          lineHeight: 1.6,
          maxWidth: 720,
        }}
      >
        <div style={{fontSize: 10, letterSpacing: "1.8px", opacity: 0.6}}>
          SOMETHING WENT WRONG
        </div>
        <p>
          This page stopped while drawing. Reloading starts it again; what you
          had set is not kept, since it is what was being drawn when it
          stopped.
        </p>
        <p style={{opacity: 0.7, wordBreak: "break-word"}}>{this.state.message}</p>
        <p style={{opacity: 0.7}}>
          The full details are in the browser console, and are worth copying
          into a bug report.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            font: "inherit",
            padding: "7px 12px",
            letterSpacing: "0.6px",
            borderRadius: 6,
            border: "1px solid currentColor",
            background: "transparent",
            color: "inherit",
            cursor: "pointer",
          }}
        >
          RELOAD
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
