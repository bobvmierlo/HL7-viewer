import { Component, type ReactNode } from 'react';
import i18n from '../i18n';
import { resetActive } from '../profiles';

const button =
  'rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

/** Instead of an empty page after a programming error; an own profile can be the cause. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        data-testid="crash"
        className="min-h-screen space-y-4 bg-white p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      >
        <h1 className="text-xl font-bold">{i18n.t('crash.title')}</h1>
        <p>{i18n.t('crash.text')}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={button} onClick={() => location.reload()}>
            {i18n.t('crash.reload')}
          </button>
          <button
            type="button"
            className={button}
            data-testid="crash-reset"
            onClick={() => {
              resetActive();
              location.reload();
            }}
          >
            {i18n.t('crash.withoutProfiles')}
          </button>
        </div>
      </div>
    );
  }
}
