import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../i18n';
import { Icon } from './Icon';
import type { FoodSuggestion } from '../lib/foodSuggest';

/**
 * One free-text box with a send button: "2 eggs, 150 g rice, 1 tbsp olive oil" (OBS-BC1840).
 * Story 27: optional suggestions from his own history under the box while he types (the "Enter
 * yourself" page); a saved meal opens its saved items.
 */
export function FoodTextBox({
  onSend,
  busy = false,
  autoFocus = false,
  rows = 2,
  suggest,
  apply,
  onPickSaved,
}: {
  onSend: (text: string) => Promise<void> | void;
  busy?: boolean;
  autoFocus?: boolean;
  rows?: number;
  suggest?: (text: string) => FoodSuggestion[];
  apply?: (text: string, s: FoodSuggestion) => string;
  onPickSaved?: (savedMealId: string) => void;
}) {
  const [text, setText] = useState('');
  const id = useId();
  const listId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  // Story 27: focus from code too; on iPhone the keyboard was already opened by the tap that led here
  // (see `primeKeyboard`), and moving focus keeps it up.
  useEffect(() => {
    if (!autoFocus) return;
    box.current?.focus({ preventScroll: true });
    releaseKeyboardProxy();
  }, [autoFocus]);
  const send = async () => {
    const v = text.trim().replace(/,\s*$/, '');
    if (!v || busy) return;
    await onSend(v);
    setText('');
  };
  const list = suggest ? suggest(text) : [];
  return (
    <form
      className="food-text"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <label className="visually-hidden" htmlFor={id}>
        {t('add.textLabel')}
      </label>
      <textarea
        id={id}
        ref={box}
        className="input food-text-input"
        rows={rows}
        autoFocus={autoFocus}
        maxLength={2000}
        placeholder={t('add.textPlaceholder')}
        value={text}
        enterKeyHint="send"
        autoComplete="off"
        aria-controls={suggest ? listId : undefined}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
      />
      <button type="submit" className="btn btn-primary food-text-send" disabled={busy || !text.trim()} aria-label={t('add.textSend')}>
        {busy ? <span className="spinner spinner-sm" aria-hidden="true" /> : <Icon name="send" />}
      </button>
      {suggest && list.length > 0 && (
        <ul id={listId} className="food-suggest" role="listbox" aria-label={t('add.suggestions')} data-testid="food-suggest">
          {list.map((s) => (
            <li key={(s.savedMealId ?? '') + s.label} role="option" aria-selected={false}>
              <button
                type="button"
                className="food-suggest-item"
                // Keep the keyboard up: the tap must not take focus away from the box first.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (s.savedMealId && onPickSaved) {
                    onPickSaved(s.savedMealId);
                    return;
                  }
                  setText((cur) => (apply ? apply(cur, s) : s.text));
                  box.current?.focus({ preventScroll: true });
                }}
              >
                {s.savedMealId ? <Icon name="meals" /> : null}
                <span>{s.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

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

function releaseKeyboardProxy(): void {
  document.querySelectorAll('input.keyboard-proxy').forEach((el) => {
    if (document.activeElement === el) return void window.setTimeout(() => el.remove(), 300);
    el.remove();
  });
}
