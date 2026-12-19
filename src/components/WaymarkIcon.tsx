import { For, Match, Switch } from 'solid-js';
import { PAINT, type Mark, type Waymark } from '../lib/waymark';

/** Size of one sign's plate, in SVG units. */
const S = 24;
const C = S / 2;
/** A cross with arms 4.6 wide and 16 long, centred on the plate. */
const CROSS = 'M9.7 4h4.6v5.7H20v4.6h-5.7V20H9.7v-5.7H4V9.7h5.7Z';

function Sign(props: { mark: Mark; x: number }) {
  const paint = () => PAINT[props.mark.color];
  return (
    <g transform={`translate(${props.x} 0)`}>
      <Switch>
        <Match when={props.mark.shape === 'anneau'}>
          <circle cx={C} cy={C} r="6.4" fill="none" stroke={paint()} stroke-width="3.4" />
        </Match>
        <Match when={props.mark.shape === 'disque'}>
          <circle cx={C} cy={C} r="7.6" fill={paint()} />
        </Match>
        <Match when={props.mark.shape === 'croix'}>
          <path d={CROSS} fill={paint()} />
        </Match>
        <Match when={props.mark.shape === 'chevalet'}>
          <path d={CROSS} fill={paint()} transform={`rotate(45 ${C} ${C})`} />
        </Match>
        <Match when={props.mark.shape === 'rectangle'}>
          <rect x="4" y="8.5" width="16" height="7" fill={paint()} />
        </Match>
      </Switch>
    </g>
  );
}

/**
 * The painted signs of a waymark on a white plate, as on the trees.
 * The image has a text label ("Balisage : anneau bleu") unless `decorative`
 * is set, for a place where the text is already next to it.
 */
export default function WaymarkIcon(props: { waymark: Waymark; decorative?: boolean; class?: string }) {
  const w = () => S * props.waymark.marks.length;
  return (
    <svg
      class={['waymark', props.class]}
      viewBox={`0 0 ${w()} ${S}`}
      width={`${props.waymark.marks.length * 1.5}em`}
      height="1.5em"
      role={props.decorative ? undefined : 'img'}
      aria-hidden={props.decorative ? 'true' : undefined}
      aria-label={props.decorative ? undefined : `Balisage : ${props.waymark.label}`}
    >
      <rect x="0.5" y="0.5" width={w() - 1} height={S - 1} rx="4" fill="#fff" stroke="#c9d2cc" />
      <For each={props.waymark.marks}>{(m, i) => <Sign mark={m} x={i() * S} />}</For>
    </svg>
  );
}
