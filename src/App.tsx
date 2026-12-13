import { Title } from '@solidjs/meta';
import { Loading, onSettled } from 'solid-js';
import { asset, paths, Router } from './router';
import './App.css';

export default function App() {
  // Production only: in dev a service worker would serve stale files.
  onSettled(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(asset('sw.js')).catch(() => {});
    }
  });

  return (
    <Router>
      {(props) => (
        <>
          <Title>Sentiers du CAF Nancy</Title>
          <header class="site-header">
            <a class="brand" href={paths()}>
              Sentiers du Club Alpin Français de Nancy
            </a>
          </header>
          <Loading fallback={<main class="page">Chargement…</main>}>{props.children}</Loading>
          <footer class="site-footer">
            <p>Circuits balisés et entretenus par les bénévoles du Club Alpin Français de Nancy.</p>
          </footer>
        </>
      )}
    </Router>
  );
}
