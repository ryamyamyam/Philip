/** Story 27: keep the iPhone keyboard up across a page change ("Enter yourself"). */
/**
 * Story 27: iPhone opens the keyboard only for a focus inside the user's tap. "Enter yourself" calls this
 * in its tap: an invisible field takes focus (keyboard up), and the page's text box takes it over on mount.
 */
export function primeKeyboard(): void {
  try {
    releaseKeyboardProxy();
    const el = document.createElement('input');
    el.setAttribute('aria-hidden', 'true');
    el.tabIndex = -1;
    el.className = 'keyboard-proxy';
    el.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;';
    document.body.appendChild(el);
    el.focus({ preventScroll: true });
    window.setTimeout(releaseKeyboardProxy, 1500);
  } catch {
    /* not critical */
  }
}

export function releaseKeyboardProxy(): void {
  document.querySelectorAll('input.keyboard-proxy').forEach((el) => {
    if (document.activeElement === el) return void window.setTimeout(() => el.remove(), 300);
    el.remove();
  });
}
