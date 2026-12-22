import { createSignal, onSettled, Show } from 'solid-js';
import { formatBytes } from '../lib/format';
import type { Download } from '../lib/types';
import { asset } from '../router';
import Icon from './Icon';

/**
 * A download button. Phones often show nothing when a download starts, so
 * the button says so for a moment after the tap. A PDF opens in a new tab.
 */
type Props = {
  download: Download;
  class?: string;
  /** Short text in place of the download's own label, which stays for screen readers. */
  label?: string;
};

export default function DownloadLink(props: Props) {
  return (
    <Show when={props.download.kind === 'pdf'} fallback={<FileLink {...props} />}>
      <PdfLink {...props} />
    </Show>
  );
}

/** A PDF opens in a new tab: the browser shows it, and the visitor can save it from there. */
function PdfLink(props: Props) {
  return (
    <a class={[props.class ?? 'btn', 'dl']} href={asset(props.download.href)} target="_blank" rel="noopener">
      <span class="dl-text">
        {props.download.label} <small>({formatBytes(props.download.bytes)})</small>{' '}
        <Icon name="external" />
        <span class="visually-hidden"> (nouvel onglet)</span>
      </span>
    </a>
  );
}

/** A file to download (GPX): the button says for a moment that the download started. */
function FileLink(props: Props) {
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
      class={[props.class ?? 'btn', 'dl', { 'is-started': started() }]}
      href={asset(props.download.href)}
      download
      onClick={onClick}
    >
      {/* Both texts share one grid cell, so the button keeps its width when the text changes. */}
      <span class="dl-text" aria-hidden={started() ? 'true' : undefined}>
        <Show when={props.label} fallback={props.download.label}>
          <span aria-hidden="true">{props.label}</span>
          <span class="visually-hidden">{props.download.label}</span>
        </Show>{' '}
        <small>({formatBytes(props.download.bytes)})</small>
      </span>
      <span class="dl-done" aria-hidden="true">
        <Icon name="check" /> Téléchargement lancé
      </span>
      <span class="visually-hidden" aria-live="polite">
        {started() ? 'Téléchargement lancé' : ''}
      </span>
    </a>
  );
}
