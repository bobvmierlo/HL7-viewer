import './harden';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './index.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { movedTo } from './moved';
import { registerServiceWorker } from './sw-register';
import { initTheme } from './theme';
import { countVisit } from './visit';

const moved = movedTo(window.location, navigator.onLine);
if (moved) window.location.replace(moved);
else start();

function start() {
  initTheme();
  registerServiceWorker();
  void countVisit();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
