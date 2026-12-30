import { Component, type ReactNode } from 'react';
import { Message } from './message';

/**
 * Shown when a page breaks or cannot load, instead of a blank screen.
 * It is a class because React offers no other way to catch these errors.
 */
export class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  override render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="page">
        <Message
          title="This page stopped working"
          action={{ label: 'Reload', onClick: () => location.reload() }}
        >
          Answers you have saved are still on this device. Check your connection, then reload.
        </Message>
      </main>
    );
  }
}
