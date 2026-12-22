import { Link, Meta } from '@solidjs/meta';
import { SHARE_IMAGE } from '../lib/share';
import { asset } from '../router';

/** Link previews need full addresses. The origin is set in vite.config.ts. */
const absolute = (path: string) => `${import.meta.env.VITE_SITE_ORIGIN}${asset(path)}`;

/**
 * The tags that WhatsApp, Signal, iMessage, Facebook, Slack... read to show a
 * link. They do not run JavaScript: the tags count in the prerendered HTML.
 */
export default function ShareTags(props: {
  title: string;
  description: string;
  /** Page address under the base, with the final "/" (GitHub Pages redirects without it). */
  path: string;
  /** Preview image under public/. */
  image: string;
  imageAlt: string;
}) {
  return (
    <>
      <Meta name="description" content={props.description} />
      <Link rel="canonical" href={absolute(props.path)} />
      <Meta property="og:type" content="website" />
      <Meta property="og:site_name" content="Sentiers du CAF Nancy" />
      <Meta property="og:locale" content="fr_FR" />
      <Meta property="og:title" content={props.title} />
      <Meta property="og:description" content={props.description} />
      <Meta property="og:url" content={absolute(props.path)} />
      <Meta property="og:image" content={absolute(props.image)} />
      <Meta property="og:image:type" content="image/jpeg" />
      <Meta property="og:image:width" content={String(SHARE_IMAGE.width)} />
      <Meta property="og:image:height" content={String(SHARE_IMAGE.height)} />
      <Meta property="og:image:alt" content={props.imageAlt} />
      <Meta name="twitter:card" content="summary_large_image" />
    </>
  );
}
