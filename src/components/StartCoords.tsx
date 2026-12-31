import { createSignal, For, onSettled, Show } from 'solid-js';
import { coordsText, geoHref, mapLinks, platformOf, type Platform } from '../lib/mapLinks';
import type { StartPoint } from '../lib/types';
import Icon from './Icon';

/**
 * The coordinates of a start point, to open in a map application. Android: a
 * plain link, the phone offers its applications. Elsewhere: a menu
 * (src/lib/mapLinks.ts). The prerendered page has the menu, which works
 * without script (<details>), except for the copy button.
 */
export default function StartCoords(props: { start: StartPoint }) {
  let menu: HTMLDetailsElement | undefined;
  const [platform, setPlatform] = createSignal<Platform>('other');
  const [copied, setCopied] = createSignal<'' | 'Copié' | 'Copie impossible'>('');
  let timer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    if (menu) menu.open = false;
  };
  onSettled(() => {
    setPlatform(platformOf(navigator));
    const outside = (e: Event) => {
      if (menu?.open && !menu.contains(e.target as Node)) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !menu?.open) return;
      close();
      menu.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  });

  const copy = async () => {
    const ok = await copyText(coordsText(props.start));
    setCopied(ok ? 'Copié' : 'Copie impossible');
    clearTimeout(timer);
    timer = setTimeout(() => {
      setCopied('');
      if (ok) close();
    }, 1500);
  };

  const Label = () => (
    <>
      <Icon name="pin" />
      <span class="visually-hidden">Ouvrir le point de départ dans une carte : </span>
      <span class="coords-text">{coordsText(props.start)}</span>
    </>
  );

  return (
    <Show
      when={platform() === 'android'}
      fallback={
        <details class="coords" ref={(el) => (menu = el)}>
          <summary class="coords-link"><Label /></summary>
          <div class="coords-menu">
            <For each={mapLinks(props.start, platform())}>
              {(l) => (
                <a href={l.href} target="_blank" rel="noopener noreferrer" onClick={close}>
                  {l.name} <Icon name="external" />
                  <span class="visually-hidden"> (nouvel onglet)</span>
                </a>
              )}
            </For>
            <button type="button" onClick={copy}>
              <span aria-live="polite">{copied() || 'Copier les coordonnées'}</span>
            </button>
          </div>
        </details>
      }
    >
      <a class="coords-link" href={geoHref(props.start)}><Label /></a>
    </Show>
  );
}

/** The clipboard API needs https; the old way covers a test on the local network. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;opacity:0';
    document.body.append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}
