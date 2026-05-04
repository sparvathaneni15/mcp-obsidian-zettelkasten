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

export function registerCreateTools(server: McpServer): void {
  server.tool(
    'create_permanent_note',
    'Create an atomic permanent note (Zettel) — a single, self-contained idea in your own words. Automatically finds related notes and adds bidirectional wikilinks.',
    {
      title: z.string().describe('Note title — should encapsulate the single idea'),
      summary: z.string().describe('One-sentence explanation of the core insight'),
      key_insight: z.string().describe('The atomic idea, clearly defined in your own words'),
      context: z.string().optional().describe('What triggered this note — book, conversation, experience, etc.'),
      tags: z.array(z.string()).optional().describe('Optional tags for categorisation'),
    },
    async ({ title, summary, key_insight, context, tags }) => {
      const date = todayISO();
      const filename = noteFilename(title);
      const filePath = notePath(FOLDERS.PERMANENT, filename);
      if (noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note already exists: ${relativePath(filePath)}` }] };
      }

      const body = [
        '## Summary',
        `> ${summary}`,
        '',
        '## Key Insight',
        key_insight,
        '',
        '## Context',
        context ?? '',
        '',
        '## Connections',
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
        appendWikilinkToNote(filePath, r.name, '## Connections');
        linked.push(r.name);
      }

      return {
        content: [{ type: 'text', text: `Created permanent note: ${relPath}${linkSummary(linked)}` }],
      };
    },
  );

  server.tool(
    'create_moc',
    'Create a Map of Content (MOC) — a structural index note that links together related permanent notes around a topic or theme.',
    {
      title: z.string().describe('MOC title (e.g. "Epistemology MOC")'),
      description: z.string().describe('Brief description of what this MOC covers'),
      linked_notes: z
        .array(
          z.object({
            path: z.string().describe('Relative path to the note'),
            annotation: z.string().optional().describe('Optional one-line annotation'),
          }),
        )
        .describe('Notes to include in this MOC'),
      tags: z.array(z.string()).optional().describe('Optional tags'),
    },
    async ({ title, description, linked_notes, tags }) => {
      const date = todayISO();
      const filename = noteFilename(title);
      const filePath = notePath(FOLDERS.PERMANENT, filename);
      if (noteExists(filePath)) {
        return { content: [{ type: 'text', text: `MOC already exists: ${relativePath(filePath)}` }] };
      }

      const linkLines = linked_notes
        .map(({ path: p, annotation }) => {
          const name = p.replace(/\.md$/, '').split('/').pop()!;
          return annotation ? `- [[${name}]] — ${annotation}` : `- [[${name}]]`;
        })
        .join('\n');

      const body = `${description}\n\n## Notes\n\n${linkLines}`;
      writeNote(
        filePath,
        buildNote({ title, date, tags: ['moc', ...(tags ?? [])] }, body),
      );

      const relPath = relativePath(filePath);
      const noteName = path.basename(filename, '.md');

      // Backlink MOC into each listed note
      for (const { path: p } of linked_notes) {
        const abs = absolutePath(p);
        appendWikilinkToNote(abs, noteName);
      }

      return {
        content: [{ type: 'text', text: `Created MOC: ${relPath}\nBacklinked into ${linked_notes.length} note(s).` }],
      };
    },
  );
}
