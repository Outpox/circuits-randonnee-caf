import { createSignal, onSettled } from 'solid-js';
import { formatBytes } from '../lib/format';
import type { Download } from '../lib/types';
import { asset } from '../router';

/**
 * A download button. Phones often show nothing when a download starts, so
 * the button says so for a moment after the tap.
 */
export default function DownloadLink(props: { download: Download; class?: string }) {
  const [started, setStarted] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onSettled(() => () => clearTimeout(timer));

  const onClick = () => {
    clearTimeout(timer);
    setStarted(true);
    timer = setTimeout(() => setStarted(false), 2500);
  };

  return (
    <a
      class={[props.class ?? 'btn', { 'is-started': started() }]}
      href={asset(props.download.href)}
      download
      onClick={onClick}
    >
      {/* Both texts share one grid cell, so the button keeps its width when the text changes. */}
      <span class="dl-text" aria-hidden={started() ? 'true' : undefined}>
        {props.download.label} <small>({formatBytes(props.download.bytes)})</small>
      </span>
      <span class="dl-done" aria-hidden="true">
        ✓ Téléchargement lancé
      </span>
      <span class="visually-hidden" aria-live="polite">
        {started() ? 'Téléchargement lancé' : ''}
      </span>
    </a>
  );
}
