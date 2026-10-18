import { createRequire } from 'node:module';
import path from 'node:path';
import { unsupportedMedia } from '../lib/errors';
import { logger } from '../lib/logger';

/** Used to lazily load the PDF parser with CJS semantics (see extractPdf). */
const requireCjs = createRequire(__filename);

/**
 * Uploaded material is treated as untrusted data end to end:
 *  - only a small allow-list of text-bearing formats is accepted
 *  - the file is read into memory (never written to disk under a user name)
 *  - extracted text is truncated before it can reach the model
 *  - instructions inside a document are never executed, only quoted as data
 */
export const MAX_EXTRACTED_CHARS = 40_000;

export const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/octet-stream', // some browsers send this for .md/.txt
] as const;

export const ACCEPTED_EXTENSIONS = ['.pdf', '.txt', '.md', '.markdown', '.csv', '.text'] as const;

export interface ExtractionResult {
  ok: true;
  text: string;
  characters: number;
  truncated: boolean;
  kind: 'pdf' | 'text';
  notice?: string;
}

export interface ExtractionFailure {
  ok: false;
  reason: string;
}

export function isAcceptedFile(filename: string, mimetype: string): boolean {
  const extension = path.extname(filename).toLowerCase();
  return (
    (ACCEPTED_EXTENSIONS as readonly string[]).includes(extension) &&
    ((ACCEPTED_MIME_TYPES as readonly string[]).includes(mimetype) || mimetype.startsWith('text/'))
  );
}

function clean(input: string): string {
  return input
    .replace(/\r\n?/g, '\n')
    // Keep the text readable but strip control characters that could confuse a prompt.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[ \t]{3,}/g, '  ')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

export async function extractTextFromUpload(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}): Promise<ExtractionResult | ExtractionFailure> {
  const extension = path.extname(file.originalname).toLowerCase();

  if (!isAcceptedFile(file.originalname, file.mimetype)) {
    throw unsupportedMedia(
      'MindMate can read PDF, TXT, Markdown and CSV files. Please convert your document, or paste the text instead.',
      { accepted: ACCEPTED_EXTENSIONS },
    );
  }

  if (extension === '.pdf' || file.mimetype === 'application/pdf') {
    return extractPdf(file.buffer);
  }

  const text = clean(file.buffer.toString('utf8'));
  if (text.length === 0) {
    return { ok: false, reason: 'That file appears to be empty, so there was nothing to read.' };
  }
  if (text.length < 40) {
    return {
      ok: false,
      reason: 'There is not enough text in that file to summarise. Try a longer document or paste the text.',
    };
  }

  const truncated = text.length > MAX_EXTRACTED_CHARS;
  return {
    ok: true,
    text: truncated ? text.slice(0, MAX_EXTRACTED_CHARS) : text,
    characters: Math.min(text.length, MAX_EXTRACTED_CHARS),
    truncated,
    kind: 'text',
    notice: truncated ? `Only the first ${MAX_EXTRACTED_CHARS.toLocaleString()} characters were used.` : undefined,
  };
}

async function extractPdf(buffer: Buffer): Promise<ExtractionResult | ExtractionFailure> {
  try {
    // Loaded lazily (it pulls in a large PDF engine) and through require(), because
    // pdf-parse mis-detects ESM dynamic import as "debug mode" and reads a fixture file.
    const pdfParse = requireCjs('pdf-parse') as (data: Buffer) => Promise<{ text?: string; numpages?: number }>;
    const result = await pdfParse(buffer);
    const text = clean(result.text ?? '');

    if (text.length < 40) {
      return {
        ok: false,
        reason:
          'No readable text could be extracted from that PDF. It is probably a scan or an image-only document. ' +
          'Paste the text manually instead - MindMate will not guess what it said.',
      };
    }

    const truncated = text.length > MAX_EXTRACTED_CHARS;
    return {
      ok: true,
      text: truncated ? text.slice(0, MAX_EXTRACTED_CHARS) : text,
      characters: Math.min(text.length, MAX_EXTRACTED_CHARS),
      truncated,
      kind: 'pdf',
      notice: truncated
        ? `Read ${result.numpages ?? 'several'} pages; only the first ${MAX_EXTRACTED_CHARS.toLocaleString()} characters were used.`
        : `${result.numpages ?? ''} page(s) read.`.trim(),
    };
  } catch (error) {
    logger.warn('pdf extraction failed', { error: String(error), size: buffer.length });
    return {
      ok: false,
      reason: 'That PDF could not be parsed. It may be corrupted or password protected. Paste the text instead.',
    };
  }
}
