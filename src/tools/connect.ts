import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  absolutePath,
  listAllMarkdownFiles,
  noteExists,
  readNote,
  relativePath,
  writeNote,
} from '../vault/index.js';
import { parseNote } from '../vault/frontmatter.js';
import { getBacklinks } from '../vault/search.js';
import path from 'path';

export function registerConnectTools(server: McpServer): void {
  server.tool(
    'link_notes',
    'Add a [[wikilink]] from one note to another. Appends the link in a "## Related" section at the end of the source note.',
    {
      from_path: z.string().describe('Relative path of the note to add the link TO (source)'),
      to_path: z.string().describe('Relative path of the note being linked TO (target)'),
      annotation: z.string().optional().describe('Optional inline annotation for the link'),
    },
    async ({ from_path, to_path, annotation }) => {
      const fromAbs = absolutePath(from_path);
      const toAbs = absolutePath(to_path);

      if (!noteExists(fromAbs)) {
        return { content: [{ type: 'text', text: `Source note not found: ${from_path}` }] };
      }
      if (!noteExists(toAbs)) {
        return { content: [{ type: 'text', text: `Target note not found: ${to_path}` }] };
      }

      const toName = path.basename(to_path, '.md');
      const linkText = annotation ? `[[${toName}]] — ${annotation}` : `[[${toName}]]`;

      let raw = readNote(fromAbs);
      if (raw.includes(`[[${toName}]]`)) {
        return {
          content: [{ type: 'text', text: `Link to [[${toName}]] already exists in ${from_path}` }],
        };
      }

      if (raw.includes('## Related')) {
        raw = raw.trimEnd() + `\n- ${linkText}\n`;
      } else {
        raw = raw.trimEnd() + `\n\n## Related\n\n- ${linkText}\n`;
      }

      writeNote(fromAbs, raw);
      return {
        content: [{ type: 'text', text: `Linked [[${toName}]] in ${from_path}` }],
      };
    },
  );

  server.tool(
    'get_backlinks',
    'Find all notes in the vault that contain a [[wikilink]] pointing to the given note.',
    {
      path: z.string().describe('Relative path of the note to find backlinks for'),
    },
    async ({ path: relPath }) => {
      const filePath = absolutePath(relPath);
      if (!noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note not found: ${relPath}` }] };
      }
      const backlinks = getBacklinks(relPath);
      if (backlinks.length === 0) {
        return { content: [{ type: 'text', text: `No backlinks found for: ${relPath}` }] };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(backlinks, null, 2) }],
      };
    },
  );

  server.tool(
    'find_related_notes',
    'Find notes related to a given note based on shared tags or shared backlink sources.',
    {
      path: z.string().describe('Relative path of the note to find related notes for'),
    },
    async ({ path: relPath }) => {
      const filePath = absolutePath(relPath);
      if (!noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note not found: ${relPath}` }] };
      }

      const { frontmatter } = parseNote(readNote(filePath));
      const targetTags = new Set(frontmatter.tags);
      const targetName = path.basename(relPath, '.md');

      const files = listAllMarkdownFiles();
      const scored = new Map<string, { path: string; title: string; score: number; reasons: string[] }>();

      for (const f of files) {
        const fRel = relativePath(f);
        if (fRel === relPath) continue;
        try {
          const raw = readNote(f);
          const { frontmatter: fm, body } = parseNote(raw);
          const fName = path.basename(fRel, '.md');

          const reasons: string[] = [];
          let score = 0;

          // shared tags
          for (const tag of fm.tags) {
            if (targetTags.has(tag)) {
              reasons.push(`shared tag: ${tag}`);
              score += 2;
            }
          }

          // links to the target note
          if (raw.includes(`[[${targetName}]]`)) {
            reasons.push('links to this note');
            score += 3;
          }

          if (score > 0) {
            scored.set(fRel, {
              path: fRel,
              title: fm.title || fName,
              score,
              reasons,
            });
          }
        } catch {
          // skip
        }
      }

      const results = [...scored.values()]
        .sort((a, b) => b.score - a.score)
        .map(({ path, title, reasons }) => ({ path, title, reasons }));

      if (results.length === 0) {
        return { content: [{ type: 'text', text: `No related notes found for: ${relPath}` }] };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
      };
    },
  );
}
