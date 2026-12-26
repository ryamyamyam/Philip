import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../i18n';
import { Icon } from '../components/Icon';
import type { FoodSuggestion } from '../lib/foodSuggest';
import { releaseKeyboardProxy } from '../lib/keyboard';
import '../i18n/lazyEn';

/**
 * Story 27: the "Enter yourself" page's text box: FoodTextBox (OBS-BC1840) plus suggestions from his own
 * history under the box while he types; a saved meal opens its saved items. Lazy, with the page.
 */
export function SuggestBox({
  onSend,
  busy = false,
  autoFocus = false,
  rows = 2,
  suggest,
  apply,
  onPickSaved,
  sendLabel,
}: {
  onSend: (text: string) => Promise<void> | void;
  busy?: boolean;
  autoFocus?: boolean;
  rows?: number;
  suggest?: (text: string) => FoodSuggestion[];
  apply?: (text: string, s: FoodSuggestion) => string;
  onPickSaved?: (savedMealId: string) => void;
  /** Story 39 (F-B16): a word beside the arrow, so the tap says what it does. */
  sendLabel?: string;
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
      <button
        type="submit"
        className={`btn btn-primary food-text-send${sendLabel ? ' food-text-send-wide' : ''}`}
        disabled={busy || !text.trim()}
        aria-label={sendLabel ?? t('add.textSend')}
      >
        {busy ? <span className="spinner spinner-sm" aria-hidden="true" /> : <Icon name="send" />}
        {sendLabel && <span className="food-text-send-word">{sendLabel}</span>}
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

