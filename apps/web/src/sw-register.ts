/**
 * Registers the service worker (offline support) through a Trusted Types policy.
 * The CSP only allows the policy `hl7viewer-sw`, and this policy only allows `/sw.js`.
 */
interface TrustedTypePolicyLike {
  createScriptURL(url: string): unknown;
}
interface TrustedTypesLike {
  createPolicy(
    name: string,
    rules: { createScriptURL: (url: string) => string },
  ): TrustedTypePolicyLike;
}

const SW_URL = '/sw.js';

export function registerServiceWorker(): void {
  // The offline single-file build runs from disk and needs no service worker.
  if (!('serviceWorker' in navigator) || import.meta.env.DEV || __OFFLINE__) return;
  const tt = (window as unknown as { trustedTypes?: TrustedTypesLike }).trustedTypes;
  const policy = tt?.createPolicy('hl7viewer-sw', {
    createScriptURL: (url) => {
      if (url !== SW_URL) throw new TypeError(`Blocked script URL: ${url}`);
      return url;
    },
  });
  const scriptUrl = (policy ? policy.createScriptURL(SW_URL) : SW_URL) as string;
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(scriptUrl, { scope: '/' });
  });
}
