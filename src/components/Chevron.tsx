/**
 * An arrow head for round buttons. The path is centred on the 24 x 24 box
 * (x from 8.5 to 15.5), so the arrow sits in the middle of the button; a
 * text arrow (‹ ›) follows the font metrics and sits too high and to one side.
 */
export default function Chevron(props: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" class="chevron">
      <path
        d={props.dir === 'left' ? 'M15.5 5 8.5 12l7 7' : 'M8.5 5l7 7-7 7'}
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}
