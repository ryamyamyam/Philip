import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../i18n';
import { ActionButton } from './ActionButton';

interface Props {
  /**
   * `session`: the workout screen, where the fallback says the ticked sets are saved.
   * `background`: Story 34.1 — a component nobody looks at (the watchers). It renders nothing on an error,
   * so a chunk it cannot load (a cold offline start) never takes the whole app down with it.
   */
  where?: 'app' | 'session' | 'background';
  children: ReactNode;
}

interface State {
  error: Error | null;
  details: boolean;
}

/**
 * Story 29 (D-052, item 3): a render error shows a plain message instead of a blank screen. Sets are written
 * to IndexedDB as they are logged, so nothing is lost; Reload starts the screen again. "Details" shows the
 * error message so it can be copied into a QA note.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, details: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('Philip screen error', error, info.componentStack);
  }

  render(): ReactNode {
    const { error, details } = this.state;
    if (!error) return this.props.children;
    if (this.props.where === 'background') return null;
    return (
      <div className="view error-fallback" role="alert">
        <div className="banner banner-danger">
          <div className="stack-sm">
            <p>{t(navigator.onLine === false ? 'crash.offline' : this.props.where === 'session' ? 'crash.session' : 'crash.app')}</p>
            <ActionButton variant="primary" onClick={() => window.location.reload()}>
              {t('crash.reload')}
            </ActionButton>
            <ActionButton variant="quiet" aria-expanded={details} onClick={() => this.setState({ details: !details })}>
              {t('crash.details')}
            </ActionButton>
            {details && <pre className="error-details">{error.message || String(error)}</pre>}
          </div>
        </div>
      </div>
    );
  }
}
