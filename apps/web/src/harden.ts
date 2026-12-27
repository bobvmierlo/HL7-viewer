/**
 * Imported first. A content security policy does not cover WebRTC, and this tool does not use it: take
 * it away, so that no code in the page can reach another computer with it. It is an extra hurdle, not
 * a guarantee: no website can keep hostile code in its own page from opening another address.
 */
for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection']) {
  if (name in window) {
    Object.defineProperty(window, name, { value: undefined, writable: false, configurable: false });
  }
}

export {};
