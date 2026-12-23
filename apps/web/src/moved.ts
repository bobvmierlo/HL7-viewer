import { OLD_SITE_URL, SITE_URL } from './routes';

/**
 * The same page at the current address, for a visitor at the old one. This is done here and not with
 * a redirect on the server: browsers that visited before start the app from their own cache, and a
 * redirected `sw.js` would keep them on that old version for good. Offline the app just works on.
 */
export function movedTo(
  { origin, pathname, search }: Pick<Location, 'origin' | 'pathname' | 'search'>,
  online: boolean,
): string | undefined {
  return origin === OLD_SITE_URL && online ? SITE_URL + pathname + search : undefined;
}
