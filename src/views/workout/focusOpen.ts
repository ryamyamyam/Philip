/** Story 21: "open the Focus editor when Settings shows" (set from Workout › Cycle plan; read once). */
let pending = false;

export function requestFocusEditor(): void {
  pending = true;
}

/** True once after a request (the editor opens and the request is used up). */
export function takeFocusEditorRequest(): boolean {
  const p = pending;
  pending = false;
  return p;
}
