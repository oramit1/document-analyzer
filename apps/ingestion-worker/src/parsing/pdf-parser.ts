import type { PageLines } from '../chunking/chunker.js';

export const PDF_PARSER = Symbol('PDF_PARSER');

export interface ParsedPdf {
  pageCount: number;
  /** Every page, in order; a page without text has no lines. */
  pages: PageLines[];
}

export interface PdfParser {
  parse(data: Uint8Array): Promise<ParsedPdf>;
}
