import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { httpStatus } from '@solidjs/web';
import { paths } from '../router';

export const route = {
  preload: () => httpStatus(404),
} satisfies RouteDefinition;

export default function NotFound() {
  return (
    <main class="page">
      <Title>Page introuvable - Sentiers du CAF Nancy</Title>
      <h1>Page introuvable</h1>
      <p><a href={paths()}>Voir tous les circuits</a></p>
    </main>
  );
}
