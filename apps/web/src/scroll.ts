/**
 * Bring `el` into view inside its nearest scrollable ancestor only. Unlike `scrollIntoView`, the
 * page itself never moves: clicking somewhere low on the page must not jump back up (or down).
 */
export function revealInContainer(el: HTMLElement): void {
  let box = el.parentElement;
  while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box || box === document.body || box === document.documentElement) return;
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < b.top) box.scrollTop -= b.top - r.top;
  else if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom, r.top - b.top);
}
