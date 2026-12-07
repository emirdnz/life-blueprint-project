import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/i18n';
import '@/styles/index.css';
import { App } from '@/app/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// A tab left open across a new release may ask for a screen file that is gone: reload once to get
// the new release instead of a blank screen. A second failure soon after is left to show.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('fd.reloadedAt') ?? 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem('fd.reloadedAt', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

// Offline support and "add to home screen" in the published build (the worker is written at build time).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('Service worker could not be registered; the app still works online.', error);
    });
  });
}
