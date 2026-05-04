import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  FOLDERS,
  noteFilename,
  notePath,
  noteExists,
  relativePath,
  absolutePath,
  writeNote,
} from '../vault/index.js';
import { buildNote, todayISO } from '../vault/frontmatter.js';
import { findRelatedNotes, appendWikilinkToNote } from '../vault/search.js';
import path from 'path';

function linkSummary(linked: string[]): string {
  return linked.length > 0
    ? `\nAuto-linked to ${linked.length} related note(s): ${linked.map((n) => `[[${n}]]`).join(', ')}`
    : '';
}

export function registerCaptureTools(server: McpServer): void {
  server.tool(
    'capture_fleeting_note',
    'Quickly capture a raw idea or thought to the inbox (Fleeting folder). Automatically finds related notes and adds bidirectional wikilinks.',
    {
      title: z.string().describe('Note title'),
      thought: z.string().describe('The raw idea or thought, exactly as it came'),
      context: z.string().optional().describe('What sparked this thought — where, when, what were you doing?'),
      action: z.string().optional().describe('What to do with this note — archive or transform?'),
      tags: z.array(z.string()).optional().describe('Optional tags'),
    },
    async ({ title, thought, context, action, tags }) => {
      const date = todayISO();
      const filename = noteFilename(title);
      const filePath = notePath(FOLDERS.FLEETING, filename);
      if (noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note already exists: ${relativePath(filePath)}` }] };
      }

      const body = [
        `# ${date}`,
        '',
        '## Thought',
        thought,
        '',
        '## Context',
        context ?? '',
        '',
        '## Action',
        action ?? '',
        '',
        '## Related',
        '',
      ].join('\n');

      writeNote(filePath, buildNote({ title, date, tags: tags ?? [] }, body));

      const relPath = relativePath(filePath);
      const noteName = path.basename(filename, '.md');
      const related = findRelatedNotes(relPath);
      const linked: string[] = [];

      for (const r of related) {
        const rAbs = absolutePath(r.path);
        appendWikilinkToNote(rAbs, noteName);
        appendWikilinkToNote(filePath, r.name);
        linked.push(r.name);
      }

      return {
        content: [{ type: 'text', text: `Created fleeting note: ${relPath}${linkSummary(linked)}` }],
      };
    },
  );

  server.tool(
    'create_literature_note',
    'Create a note capturing insights from a source (article, book, video, paper, etc.). Automatically finds related notes and adds bidirectional wikilinks.',
    {
      title: z.string().describe('Note title'),
      source_title: z.string().optional().describe('Title of the source'),
      author: z.string().optional().describe('Author(s) of the source'),
      source_type: z.string().optional().describe('Type of source: article, book, video, paper, podcast, etc.'),
      source_url: z.string().optional().describe('URL or citation for the source'),
      main_points: z.array(z.string()).describe('Key ideas or takeaways from the source'),
      quotes: z.array(z.string()).optional().describe('Memorable quotes from the source'),
      reflections: z.string().optional().describe('How this connects to or challenges your existing knowledge'),
      tags: z.array(z.string()).optional().describe('Optional tags'),
    },
    async ({ title, source_title, author, source_type, source_url, main_points, quotes, reflections, tags }) => {
      const date = todayISO();
      const filename = noteFilename(title);
      const filePath = notePath(FOLDERS.LITERATURE, filename);
      if (noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note already exists: ${relativePath(filePath)}` }] };
      }

      const pointLines = main_points.map((p) => `- ${p}`).join('\n');
      const quoteLines = quotes && quotes.length > 0
        ? quotes.map((q) => `> "${q}"`).join('\n\n')
        : '> ""';

      const body = [
        '## Source',
        `- **Title**: ${source_title ?? ''}`,
        `- **Author**: ${author ?? ''}`,
        `- **Type**: ${source_type ?? ''}`,
        `- **URL**: ${source_url ?? ''}`,
        `- **Date Read**: ${date}`,
        '',
        '## Main Points',
        pointLines,
        '',
        '## Memorable Quotes',
        quoteLines,
        '',
        '## Reflections',
        reflections ?? '',
        '',
        '## Potential Permanent Notes/Connected Literature Notes',
        '',
      ].join('\n');

      const fm: Record<string, unknown> = { title, date, tags: tags ?? [] };
      if (author) fm.author = author;
      if (source_url) fm.source = source_url;
      writeNote(filePath, buildNote(fm, body));

      const relPath = relativePath(filePath);
      const noteName = path.basename(filename, '.md');
      const related = findRelatedNotes(relPath);
      const linked: string[] = [];

      for (const r of related) {
        const rAbs = absolutePath(r.path);
        appendWikilinkToNote(rAbs, noteName);
        appendWikilinkToNote(filePath, r.name, '## Potential Permanent Notes/Connected Literature Notes');
        linked.push(r.name);
      }

      return {
        content: [{ type: 'text', text: `Created literature note: ${relPath}${linkSummary(linked)}` }],
      };
    },
  );
}
