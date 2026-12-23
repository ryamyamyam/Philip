/**
 * Story 35 (D-058): Philip's dialog box pages like a handheld RPG textbox.
 *
 * The box is capped at DIALOG_ROWS rows so Philip's portrait stands taller than the frame he speaks
 * from. A longer line is cut into pages the owner taps through, and **every cut lands between
 * sentences**. A sentence too long for the cap on its own keeps its own page and the box grows for
 * it — Philip sits inside the frame there, which is the lesser evil. The first build split such a
 * sentence between words and produced pages like "weigh-in." and "189 g." on their own; breaking a
 * clause to protect a visual effect is the wrong trade.
 *
 * Measuring is the caller's job: `fits` is given a candidate page and answers whether it stays
 * inside the cap at the current width and text size. That keeps this module pure and testable, and
 * lets the component re-page when Dynamic Type or rotation changes the answer.
 */

/** Rows of text a page may fill. Two keeps the box at 96px, shorter than the 112px portrait. */
export const DIALOG_ROWS = 2;

/** Sentence ends, keeping their punctuation. Abbreviations are not worth the complexity here. */
export function splitSentences(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  return trimmed.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
}

/**
 * Cuts `text` into pages at sentence ends. Always returns at least one page, and the pages joined by
 * single spaces give the text back, so paging can never drop what Philip said.
 */
export function paginate(text: string, fits: (s: string) => boolean): string[] {
  const sentences = splitSentences(text);
  if (!sentences.length) return [text];
  const pages: string[] = [];
  let page = '';
  for (const sentence of sentences) {
    const candidate = page ? `${page} ${sentence}` : sentence;
    if (fits(candidate)) {
      page = candidate;
      continue;
    }
    if (page) {
      pages.push(page);
      page = '';
    }
    // Too long for the cap on its own: it still gets a whole page, and the box grows to hold it.
    page = sentence;
  }
  if (page) pages.push(page);
  return pages.length ? pages : [text];
}
