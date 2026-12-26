import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AmbientScene } from '../../components/AmbientScene';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import type { Meal, YMD } from '../../db/types';
import { getProfile } from '../../db/repo';
import { t } from '../../i18n';
import { AnalysisError, analyzeFoodPhoto, analyzeFoodPhotos, PHOTO_DETAILS_MAX, PHOTO_MAX, type AnalysisErrorCode } from '../../services/foodAnalysis';
import { t31 } from '../../i18n/s31';
import './photos.css';
import { cloudToken, cloudUrl } from '../../services/coachCloud';
import { useUI } from '../../ui';
import { fromAnalysis, manualItem } from './reviewModel';
import '../../i18n/lazyEn';

type State = { status: 'details' } | { status: 'analyzing' } | { status: 'error'; code: AnalysisErrorCode; retryAfter: number | null; model: string };

/**
 * Capture → details (optional note, OBS-D9A254) → analyzing → (review | error with retry/manual/Claude fallback).
 * Nothing is sent to Gemini until the owner taps Add details or Just judge it.
 */
/** Story 31 (D-054): the photos he picked, trimmed to PHOTO_MAX, and whether any were left out. */
export function takePhotos(files: readonly File[], have = 0): { files: File[]; dropped: boolean } {
  const room = Math.max(0, PHOTO_MAX - have);
  return { files: files.slice(0, room), dropped: files.length > room };
}

export default function PhotoSheet({ date, meal, files: picked }: { date: YMD; meal: Meal; files: File[] }) {
  const { closeSheet, openSheet } = useUI();
  const [state, setState] = useState<State>({ status: 'details' });
  const [details, setDetails] = useState('');
  const detailsId = useId();
  const hintId = useId();
  // Story 31 (D-054): one or more photos of ONE meal, each with an optional description (several = a carousel).
  const [files, setFiles] = useState<File[]>(() => takePhotos(picked).files);
  const [dropped, setDropped] = useState(() => takePhotos(picked).dropped);
  const [notes, setNotes] = useState<string[]>(() => takePhotos(picked).files.map(() => ''));
  const [previews, setPreviews] = useState<string[]>([]);
  const [current, setCurrent] = useState(0);
  const railRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const many = files.length > 1;

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const addPhotos = (more: File[]) => {
    const { files: add, dropped: over } = takePhotos(more, files.length);
    setDropped(over);
    if (!add.length) return;
    setFiles((prev) => [...prev, ...add]);
    setNotes((prev) => [...prev, ...add.map(() => '')]);
  };
  const removePhoto = (i: number) => {
    if (files.length <= 1) return;
    const nextFiles = files.filter((_, j) => j !== i);
    const nextNotes = notes.filter((_, j) => j !== i);
    setFiles(nextFiles);
    setNotes(nextNotes);
    setCurrent(Math.min(current, files.length - 2));
    /**
     * Story 39 (F-B6): with one photo left the screen asks for one note, and the note that belonged to
     * the photo he kept was still in the per-photo list -- out of sight and never sent. It moves into
     * the box he can now see.
     */
    if (nextFiles.length === 1) {
      const keep = (nextNotes[0] ?? '').trim();
      if (keep) setDetails((d) => (d.trim() ? `${d.trim()} ${keep}` : keep));
    }
  };
  const onScroll = () => {
    const el = railRef.current;
    if (el && el.clientWidth > 0) setCurrent(Math.round(el.scrollLeft / el.clientWidth));
  };

  const run = useCallback(async (note: string, perPhoto?: string[]) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setState({ status: 'analyzing' });
    const profile = await getProfile();
    try {
      // Story 31.2: if Google can't be reached from this network, the request goes once through Philip's Worker.
      const url = cloudUrl();
      const token = url ? await cloudToken() : null;
      const relay = url && token ? { url, token } : null;
      const result =
        perPhoto && files.length > 1
          ? await analyzeFoodPhotos(files, { apiKey: profile.geminiKey, model: profile.geminiModel, descriptions: perPhoto, signal: ctrl.signal, relay })
          : await analyzeFoodPhoto(files[0]!, { apiKey: profile.geminiKey, model: profile.geminiModel, details: note, signal: ctrl.signal, relay });
      if (ctrl.signal.aborted) return;
      const used = perPhoto && files.length > 1 ? perPhoto.map((d) => d.trim()).filter(Boolean).join(' / ') : note.trim();
      openSheet({
        kind: 'review',
        date,
        meal,
        items: fromAnalysis(result.items),
        provider: 'gemini',
        model: result.model,
        notes: used ? [t('photo.detailsUsed', { details: used }), ...result.notes] : result.notes,
        analyzedAt: Date.now(),
        // Story 39 (F-A6, F-B12): both were worked out and neither was ever shown.
        totalsMismatch: result.totalsMismatch,
        ...(result.dropped ? { dropped: result.dropped } : {}),
      });
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const err = e instanceof AnalysisError ? e : new AnalysisError('invalidResponse', String(e));
      setState({ status: 'error', code: err.code, retryAfter: err.retryAfterSec, model: profile.geminiModel ?? '' });
    }
  }, [files, date, meal, openSheet]);

  useEffect(() => () => abortRef.current?.abort(), []);

  return (
    <Sheet title={t('photo.title')} onClose={closeSheet} full>
      <div className="stack">
        {!many && previews[0] && <img className="photo-preview" src={previews[0]} alt="" />}
        {dropped && <p className="small" role="status">{t31('photos.max', { n: PHOTO_MAX })}</p>}
        {many && state.status === 'details' ? (
          <form
            className="stack-sm photo-details"
            onSubmit={(e) => {
              e.preventDefault();
              void run('', notes);
            }}
          >
            <p className="small">{t31('photos.oneMeal')}</p>
            <div className="photo-carousel" ref={railRef} onScroll={onScroll} role="group" aria-roledescription="carousel" aria-label={t31('photos.aria')} data-testid="photo-carousel">
              {files.map((f, i) => (
                <div key={`${f.name}-${f.size}-${i}`} className="photo-slide" role="group" aria-roledescription="slide" aria-label={t31('photos.of', { n: i + 1, total: files.length })}>
                  {previews[i] && <img className="photo-preview" src={previews[i]} alt="" />}
                  <label className="field-label" htmlFor={`${detailsId}-${i}`}>
                    {t31('photos.describe')}
                  </label>
                  <textarea
                    id={`${detailsId}-${i}`}
                    className="input food-text-input"
                    rows={2}
                    maxLength={PHOTO_DETAILS_MAX}
                    placeholder={t31('photos.placeholder')}
                    value={notes[i] ?? ''}
                    onChange={(e) => setNotes(notes.map((n, j) => (j === i ? e.target.value : n)))}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => removePhoto(i)}>
                    {t31('photos.remove')}
                  </button>
                </div>
              ))}
            </div>
            <div className="photo-dots num small" aria-hidden="true">
              {files.map((_, i) => (
                <span key={i} className="photo-dot" aria-current={i === current} />
              ))}
            </div>
            {files.length < PHOTO_MAX && (
              <label className="btn btn-secondary btn-block">
                <Icon name="camera" /> {t31('photos.add')}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="visually-hidden"
                  onChange={(e) => {
                    addPhotos([...(e.target.files ?? [])]);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            <button type="submit" className="btn btn-primary btn-block">
              <Icon name="send" /> {t('photo.addDetails')}
            </button>
          </form>
        ) : state.status === 'details' ? (
          <form
            className="stack-sm photo-details"
            onSubmit={(e) => {
              e.preventDefault();
              void run(details);
            }}
          >
            <label className="field-label" htmlFor={detailsId}>
              {t('photo.detailsLabel')}
            </label>
            <textarea
              id={detailsId}
              className="input food-text-input"
              rows={3}
              maxLength={PHOTO_DETAILS_MAX}
              placeholder={t('photo.detailsPlaceholder')}
              aria-describedby={hintId}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
            <span id={hintId} className="subtle">
              {t('photo.detailsHint')}
            </span>
            <label className="btn btn-secondary btn-block">
              <Icon name="camera" /> {t31('photos.add')}
              <input
                type="file"
                accept="image/*"
                multiple
                className="visually-hidden"
                onChange={(e) => {
                  // Story 31: the first photo's note moves to its own description box.
                  setNotes((prev) => [details, ...prev.slice(1)]);
                  addPhotos([...(e.target.files ?? [])]);
                  e.target.value = '';
                }}
              />
            </label>
            <button type="submit" className="btn btn-primary btn-block" disabled={!details.trim()}>
              <Icon name="send" /> {t('photo.addDetails')}
            </button>
            <button type="button" className="btn btn-secondary btn-block" onClick={() => void run('')}>
              {t('photo.skipDetails')}
            </button>
          </form>
        ) : state.status === 'analyzing' ? (
          <div className="analyzing" role="status" aria-live="polite">
            <AmbientScene variant="analyzing" />
            <strong>{t('photo.analyzing')}</strong>
            <span className="subtle">{t('photo.analyzingHint')}</span>
          </div>
        ) : (
          <>
            <div className={`banner ${state.code === 'noKey' ? 'banner-brand' : 'banner-danger'}`} role="alert">
              <Icon name={state.code === 'noKey' ? 'info' : 'warning'} />
              <span>
                {state.code === 'noKey' ? t('photo.noKey') : t(`gemini.error.${state.code}`, { model: state.model })}
                {state.code === 'rateLimited' && state.retryAfter ? ` (~${Math.ceil(state.retryAfter)}s)` : ''}
              </span>
            </div>
            <div className="stack-sm">
              {state.code !== 'noKey' && (
                <button type="button" className="btn btn-primary btn-block" onClick={() => void run(details, many ? notes : undefined)}>
                  {t('common.retry')}
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-block" onClick={() => openSheet({ kind: 'handoff', date, meal, files, details: (many ? notes.map((n) => n.trim()).filter(Boolean).join(' / ') : details.trim()) || null })}>
                <Icon name="sparkle" /> {t('photo.useClaude')}
              </button>
              <button type="button" className="btn btn-secondary btn-block" onClick={() =>
                  openSheet({ kind: 'review', date, meal, items: [manualItem()], provider: 'gemini', model: '', notes: [], analyzedAt: Date.now() })
                }
              >
                <Icon name="pencil" /> {t('photo.useManual')}
              </button>
            </div>
          </>
        )}
        <p className="subtle">{t('photo.privacy')}</p>
      </div>
    </Sheet>
  );
}
