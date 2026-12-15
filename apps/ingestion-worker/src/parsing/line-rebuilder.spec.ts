import { rebuildLines, type PositionedText } from './line-rebuilder.js';

const FONT = 12;
const CHAR_WIDTH = 6;

/** A text run as pdf.js reports it: width from the text, height = font size. */
function run(text: string, x: number, y: number, height = FONT): PositionedText {
  return { text, x, y, width: text.length * CHAR_WIDTH, height };
}

describe('rebuildLines', () => {
  it('orders lines top to bottom (higher y first)', () => {
    const lines = rebuildLines([
      run('third', 72, 660),
      run('first', 72, 700),
      run('second', 72, 680),
    ]);

    expect(lines).toEqual(['first', 'second', 'third']);
  });

  it('joins the runs of one line left to right, whatever order they arrive in', () => {
    const lines = rebuildLines([run('world', 72 + 6 * CHAR_WIDTH, 700), run('Hello', 72, 700)]);

    expect(lines).toEqual(['Hello world']);
  });

  it('treats small baseline differences as the same line', () => {
    const lines = rebuildLines([run('E = mc', 72, 700), run('2', 72 + 6 * CHAR_WIDTH, 704, 8)]);

    expect(lines).toEqual(['E = mc2']);
  });

  it('does not add a space between runs that touch', () => {
    const lines = rebuildLines([run('Docu', 72, 700), run('ment', 72 + 4 * CHAR_WIDTH, 700)]);

    expect(lines).toEqual(['Document']);
  });

  it('does not double spaces that are already in the text', () => {
    const lines = rebuildLines([run('one ', 72, 700), run(' two', 72 + 8 * CHAR_WIDTH, 700)]);

    expect(lines).toEqual(['one two']);
  });

  it('skips whitespace-only runs and drops empty lines', () => {
    const lines = rebuildLines([run('  ', 72, 720), run('text', 72, 700), run('', 72, 680)]);

    expect(lines).toEqual(['text']);
  });

  it('keeps lines that are closer than a line height apart separate', () => {
    const lines = rebuildLines([run('upper', 72, 700), run('lower', 72, 686)]);

    expect(lines).toEqual(['upper', 'lower']);
  });

  it('returns no lines for an empty page', () => {
    expect(rebuildLines([])).toEqual([]);
  });
});
