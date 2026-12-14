import { iconSvg, type IconName } from '../lib/icons';

/** An icon from src/icons/, 1em square: it follows the font size and the text colour. */
export default function Icon(props: { name: IconName; class?: string }) {
  // Our own SVG files from the repository, not visitor input.
  // oxlint-disable-next-line solid/no-innerhtml
  return <span class={['icon', props.class]} innerHTML={iconSvg(props.name)} />;
}
