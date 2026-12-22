import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './index.css';
import { App } from './App';
import { registerServiceWorker } from './sw-register';
import { initTheme } from './theme';
import { countVisit } from './visit';

initTheme();
registerServiceWorker();
void countVisit();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
