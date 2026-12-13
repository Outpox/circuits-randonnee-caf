import type { ParentProps } from 'solid-js';
import { HydrationScript } from '@solidjs/web';

// The document shell (replaces index.html). Site-wide head tags go here;
// per-page tags (<Title>, <Meta>) live in the route modules.
export default function Document(props: ParentProps) {
  return (
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
        <link rel="icon" href={`${import.meta.env.BASE_URL}favicon.ico`} />
        <title>Sentiers du CAF Nancy</title>
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
