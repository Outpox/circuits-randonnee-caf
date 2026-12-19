import { For } from 'solid-js';
import { DIFFICULTY_LABEL, difficultyRank, type Difficulty } from '../lib/difficulty';

/**
 * Difficulty as a coloured badge: 1 to 3 filled bars and the word.
 * The bars and the word carry the level, so the colour is not the only sign.
 */
export default function DifficultyBadge(props: { level: Difficulty; class?: string }) {
  return (
    <span class={['difficulty', `difficulty-${props.level}`, props.class]} title={`Difficulté : ${DIFFICULTY_LABEL[props.level]}`}>
      <span class="difficulty-bars" aria-hidden="true">
        <For each={[1, 2, 3]}>{(n) => <span class={{ 'is-on': n <= difficultyRank(props.level) }} />}</For>
      </span>
      <span class="visually-hidden">Difficulté : </span>
      {DIFFICULTY_LABEL[props.level]}
    </span>
  );
}
