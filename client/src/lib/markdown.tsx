import { Fragment, type ReactNode } from 'react';

/**
 * A small markdown renderer for assistant answers and saved materials.
 *
 * It deliberately does NOT use dangerouslySetInnerHTML: the model's output and
 * the student's own notes are untrusted text, so every construct is turned into
 * a React element. Anything unrecognised is rendered as plain text.
 *
 * Supported: headings, bold, italic, inline code, fenced code, ordered and
 * unordered lists, task lists, blockquotes, tables, horizontal rules and links
 * (http/https/mailto only).
 */

const INLINE_PATTERN = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\n]+\*)|(\[[^\]]+\]\([^)\s]+\))/g;

function safeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^(https?:|mailto:|#|\/)/i.test(trimmed)) return trimmed;
  return null;
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_PATTERN.lastIndex = 0;

  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('`')) {
      nodes.push(
        <code key={key} className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*')) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      const url = linkMatch ? safeUrl(linkMatch[2]!) : null;
      if (linkMatch && url) {
        nodes.push(
          <a key={key} href={url} target="_blank" rel="noopener noreferrer">
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function renderTable(rows: string[][], key: string): ReactNode {
  const [header, ...body] = rows;
  if (!header) return null;
  return (
    <div key={key} className="overflow-x-auto">
      <table>
        <thead>
          <tr>
            {header.map((cell, index) => (
              <th key={index}>{inline(cell, `${key}-h${index}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{inline(cell, `${key}-r${rowIndex}c${cellIndex}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Markdown({ content, className }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let key = 0;

  const nextKey = () => `md-${key++}`;

  while (index < lines.length) {
    const line = lines[index]!;

    // Fenced code
    if (line.trimStart().startsWith('```')) {
      const language = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index]!.trimStart().startsWith('```')) {
        codeLines.push(lines[index]!);
        index += 1;
      }
      index += 1;
      blocks.push(
        <pre key={nextKey()} data-language={language || undefined}>
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    if (line.trim() === '') {
      index += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push(<hr key={nextKey()} />);
      index += 1;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = Math.min(heading[1]!.length, 6);
      const text = heading[2]!.trim();
      const id = nextKey();
      const children = inline(text, id);
      if (level === 1) blocks.push(<h2 key={id}>{children}</h2>);
      else if (level === 2) blocks.push(<h3 key={id}>{children}</h3>);
      else blocks.push(<h4 key={id}>{children}</h4>);
      index += 1;
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index]!.trimStart().startsWith('>')) {
        quoteLines.push(lines[index]!.trimStart().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push(<blockquote key={nextKey()}>{inline(quoteLines.join(' '), nextKey())}</blockquote>);
      continue;
    }

    // Table
    if (line.includes('|') && lines[index + 1] && /^\s*\|?[\s:-]*\|[\s:|-]*$/.test(lines[index + 1]!)) {
      const rows: string[][] = [];
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());
      rows.push(parseRow(line));
      index += 2;
      while (index < lines.length && lines[index]!.includes('|') && lines[index]!.trim() !== '') {
        rows.push(parseRow(lines[index]!));
        index += 1;
      }
      blocks.push(renderTable(rows, nextKey()));
      continue;
    }

    // Task list / unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: { text: string; checked: boolean | null }[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index]!)) {
        const raw = lines[index]!.replace(/^\s*[-*+]\s+/, '');
        const taskMatch = raw.match(/^\[( |x|X)\]\s*(.*)$/);
        items.push(
          taskMatch
            ? { text: taskMatch[2]!, checked: taskMatch[1]!.toLowerCase() === 'x' }
            : { text: raw, checked: null },
        );
        index += 1;
      }
      const isTaskList = items.some((item) => item.checked !== null);
      blocks.push(
        <ul key={nextKey()} className={isTaskList ? 'list-none ps-0' : undefined}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex} className={isTaskList ? 'flex items-start gap-2' : undefined}>
              {item.checked !== null ? (
                <>
                  <span
                    aria-hidden="true"
                    className={`mt-[0.35em] inline-flex size-4 shrink-0 items-center justify-center rounded border border-line-strong text-[0.7em] ${
                      item.checked ? 'bg-primary text-on-primary' : 'bg-surface'
                    }`}
                  >
                    {item.checked ? '✓' : ''}
                  </span>
                  <span>
                    <span className="sr-only">{item.checked ? 'Done: ' : 'Not done: '}</span>
                    {inline(item.text, `li-${key}-${itemIndex}`)}
                  </span>
                </>
              ) : (
                inline(item.text, `li-${key}-${itemIndex}`)
              )}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index]!)) {
        items.push(lines[index]!.replace(/^\s*\d+[.)]\s+/, ''));
        index += 1;
      }
      blocks.push(
        <ol key={nextKey()}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{inline(item, `ol-${key}-${itemIndex}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index]!.trim() !== '' &&
      !/^(#{1,6}\s|>|\s*[-*+]\s|\s*\d+[.)]\s|```)/.test(lines[index]!) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[index]!.trim())
    ) {
      paragraph.push(lines[index]!);
      index += 1;
    }
    if (paragraph.length > 0) {
      blocks.push(<p key={nextKey()}>{inline(paragraph.join(' '), nextKey())}</p>);
    }
  }

  return (
    <div className={className ? `mm-prose ${className}` : 'mm-prose'}>
      {blocks.map((block, blockIndex) => (
        <Fragment key={blockIndex}>{block}</Fragment>
      ))}
    </div>
  );
}

/**
 * Pulls flashcard pairs and quiz questions out of an assistant answer so they
 * can be studied interactively and saved as structured data.
 */
export function parseFlashcards(content: string): { front: string; back: string }[] {
  const cards: { front: string; back: string }[] = [];
  const pattern = /\*\*Front:\*\*\s*(.+?)\s*\n\s*\*\*Back:\*\*\s*(.+?)(?=\n\s*(?:[-*]\s*\*\*Front|$)|\n\n|$)/gis;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    const front = match[1]!.replace(/^["']|["']$/g, '').trim();
    const back = match[2]!.replace(/\s+/g, ' ').trim();
    if (front && back) cards.push({ front, back });
  }
  return cards;
}

export function parseQuestions(content: string): { question: string; answer: string }[] {
  const questions: { question: string; answer: string }[] = [];
  const pattern = /^\s*\d+[.)]\s+(.+?)\n(?:.*?\n)*?\s*\*\*Answer:\*\*\s*(.+?)$/gim;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    const question = match[1]!.replace(/\s+/g, ' ').trim();
    const answer = match[2]!.replace(/\s+/g, ' ').trim();
    if (question && answer) questions.push({ question, answer });
  }
  return questions;
}
