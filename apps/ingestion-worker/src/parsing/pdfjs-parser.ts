import { Injectable } from '@nestjs/common';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageLines } from '../chunking/chunker.js';
import { rebuildLines, type PositionedText } from './line-rebuilder.js';
import type { ParsedPdf, PdfParser } from './pdf-parser.js';

const PDFJS_ERRORS_ONLY = 0;
// transform = [scaleX, skewY, skewX, scaleY, translateX, translateY]
const TRANSFORM_SCALE_Y = 3;
const TRANSFORM_X = 4;
const TRANSFORM_Y = 5;
const FALLBACK_FONT_HEIGHT = 10;

interface PdfJsTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

@Injectable()
export class PdfJsParser implements PdfParser {
  async parse(data: Uint8Array): Promise<ParsedPdf> {
    // pdf.js takes ownership of the buffer it is given, so hand it a copy.
    const loadingTask = getDocument({
      data: new Uint8Array(data),
      disableFontFace: true,
      verbosity: PDFJS_ERRORS_ONLY,
    });
    try {
      const document = await loadingTask.promise;
      const pages: PageLines[] = [];
      for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
        const page = await document.getPage(pageNumber);
        const content = await page.getTextContent();
        const lines = rebuildLines(content.items.filter(isTextItem).map(toPositionedText));
        pages.push({
          pageNumber,
          lines: lines.map((text, index) => ({ lineNumber: index + 1, text })),
        });
        page.cleanup();
      }
      return { pageCount: document.numPages, pages };
    } finally {
      await loadingTask.destroy();
    }
  }
}

// getTextContent() mixes text items with marked-content markers, which have no `str`.
function isTextItem<T extends object>(item: T): item is T & PdfJsTextItem {
  return 'str' in item && 'transform' in item;
}

function toPositionedText(item: PdfJsTextItem): PositionedText {
  const height = item.height || Math.abs(item.transform[TRANSFORM_SCALE_Y]) || FALLBACK_FONT_HEIGHT;
  return {
    text: item.str,
    x: item.transform[TRANSFORM_X],
    y: item.transform[TRANSFORM_Y],
    width: item.width,
    height,
  };
}
