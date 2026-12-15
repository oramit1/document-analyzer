/** A run of text on a page, positioned in PDF user space (origin bottom-left, y grows upwards). */
export interface PositionedText {
  text: string;
  x: number;
  y: number;
  width: number;
  /** Font height; used for the same-line tolerance and for detecting word gaps. */
  height: number;
}

/** Items whose baselines differ by less than this share of the font height are on one line. */
const SAME_LINE_RATIO = 0.5;
/** A horizontal gap wider than this share of the font height separates two words. */
const WORD_GAP_RATIO = 0.2;
const MIN_TOLERANCE = 1;

interface LineGroup {
  y: number;
  height: number;
  items: PositionedText[];
}

/**
 * Rebuilds the visual lines of one page: groups text runs by y, sorts each line by x and
 * returns the non-empty lines top to bottom. Line N of a page is `result[N - 1]`.
 */
export function rebuildLines(items: readonly PositionedText[]): string[] {
  const visible = items.filter((item) => item.text.trim() !== '');
  const topToBottom = [...visible].sort((a, b) => b.y - a.y || a.x - b.x);
  return groupByLine(topToBottom)
    .map(joinLine)
    .filter((line) => line !== '');
}

function groupByLine(sortedItems: readonly PositionedText[]): LineGroup[] {
  const lines: LineGroup[] = [];
  for (const item of sortedItems) {
    const current = lines.at(-1);
    if (current && isSameLine(current, item)) {
      current.items.push(item);
      continue;
    }
    lines.push({ y: item.y, height: item.height, items: [item] });
  }
  return lines;
}

function isSameLine(line: LineGroup, item: PositionedText): boolean {
  const tolerance = Math.max(Math.min(line.height, item.height) * SAME_LINE_RATIO, MIN_TOLERANCE);
  return Math.abs(line.y - item.y) <= tolerance;
}

function joinLine(line: LineGroup): string {
  const leftToRight = [...line.items].sort((a, b) => a.x - b.x);
  let text = '';
  let previous: PositionedText | undefined;
  for (const item of leftToRight) {
    if (previous && needsSpace(previous, item, text)) text += ' ';
    text += item.text;
    previous = item;
  }
  return text.replace(/\s+/g, ' ').trim();
}

function needsSpace(previous: PositionedText, next: PositionedText, textSoFar: string): boolean {
  if (textSoFar.endsWith(' ') || next.text.startsWith(' ')) return false;
  const gap = next.x - (previous.x + previous.width);
  return gap > Math.min(previous.height, next.height) * WORD_GAP_RATIO;
}
