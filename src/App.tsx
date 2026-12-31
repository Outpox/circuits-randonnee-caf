import { Title } from '@solidjs/meta';
import { Loading, onSettled, Show } from 'solid-js';
import { asset, paths, Router } from './router';
import './App.css';
import { FOOTER_TEXT } from './lib/copy';

export default function App() {
  // Production only: in dev a service worker would serve stale files.
  onSettled(() => {
    // iOS Safari ignores user-scalable=no: cancel its pinch gesture. Leaflet
    // uses touch events for its own pinch, so the map still zooms.
    const noPinch = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', noPinch);

    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(asset('sw.js')).catch(() => {});
    }
    return () => document.removeEventListener('gesturestart', noPinch);
  });

  return (
    <Router>
      {(props) => (
        <>
          <Title>Sentiers du CAF Nancy</Title>
          <header class="site-header">
            <a class="brand" href={paths()}>
              CAF Nancy
            </a>
          </header>
          <Show when={import.meta.env.VITE_DEV_BADGE}>
            <span class="dev-badge">DEV</span>
          </Show>
          <Loading fallback={<main class="page">Chargement…</main>}>{props.children}</Loading>
          <footer class="site-footer">
            <p>{FOOTER_TEXT}</p>
          </footer>
        </>
      )}
    </Router>
  );
}
