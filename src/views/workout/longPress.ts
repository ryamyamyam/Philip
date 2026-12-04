import { useRef } from 'react';

/**
 * Long press (OBS-DD5F16): calls `fn` after `ms` of holding still. Moving more than 10 px or lifting
 * the finger cancels it. Returns pointer handlers and `fired()`, so a click that ends a long press
 * can be ignored.
 */
export function useLongPress(fn: (() => void) | undefined, ms = 450) {
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    origin.current = null;
  };
  return {
    handlers: fn
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            firedRef.current = false;
            origin.current = { x: e.clientX, y: e.clientY };
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => {
              firedRef.current = true;
              origin.current = null;
              fn();
            }, ms);
          },
          onPointerMove: (e: React.PointerEvent) => {
            const o = origin.current;
            if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 10) clear();
          },
          onPointerUp: clear,
          onPointerCancel: clear,
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
          onClickCapture: (e: React.MouseEvent) => {
            if (firedRef.current) {
              e.preventDefault();
              e.stopPropagation();
              firedRef.current = false;
            }
          },
        }
      : {},
  };
}
