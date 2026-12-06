// Entry of the React bundle. The shell imports it, puts an element on the page and asks for a page in it.
import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { CalendarPage, type CalendarPageProps } from './calendar/CalendarPage';

// For the test that holds this model to the old one.
export { buildEvents } from './calendar/events';

// A page that cannot be drawn is handed back to the shell, which shows the old one.
class Fallback extends Component<{ onError: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: unknown) { this.props.onError(error); }
  override render() { return this.state.failed ? null : this.props.children; }
}

/** Draws before returning, so the shell can then move focus and restore the scroll place. Returns the way to remove it. */
export function mountCalendar(element: Element, props: CalendarPageProps, onError: (error: unknown) => void): () => void {
  const root = createRoot(element, { onCaughtError: () => {} });
  flushSync(() => root.render(<Fallback onError={onError}><CalendarPage {...props} /></Fallback>));
  return () => root.unmount();
}
