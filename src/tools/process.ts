import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  FOLDERS,
  absolutePath,
  noteExists,
  noteFilename,
  notePath,
  readNote,
  relativePath,
  moveNote,
  writeNote,
} from '../vault/index.js';
import { buildNote, parseNote, todayISO } from '../vault/frontmatter.js';
import path from 'path';

export function registerProcessTools(server: McpServer): void {
  server.tool(
    'process_fleeting_note',
    'Process a fleeting note from the inbox: either promote it to a permanent note (with optional rewrite), or move it as-is to Permanent. This is the core "inbox zero" workflow.',
    {
      path: z.string().describe('Relative path to the fleeting note (e.g. "Fleeting/my-idea.md")'),
      permanent_title: z
        .string()
        .optional()
        .describe('New title for the permanent note. If omitted, the fleeting note is moved as-is.'),
      content: z
        .string()
        .optional()
        .describe('Refined content for the permanent note. If omitted, the original body is kept.'),
      tags: z.array(z.string()).optional().describe('Tags for the resulting permanent note'),
    },
    async ({ path: relPath, permanent_title, content, tags }) => {
      const srcAbs = absolutePath(relPath);
      if (!noteExists(srcAbs)) {
        return { content: [{ type: 'text', text: `Note not found: ${relPath}` }] };
      }

      const raw = readNote(srcAbs);
      const { frontmatter, body } = parseNote(raw);

      const finalTitle = permanent_title ?? frontmatter.title;
      const finalContent = content ?? body;
      const finalTags = tags ?? frontmatter.tags;

      const destFilename = noteFilename(finalTitle);
      const destAbs = notePath(FOLDERS.PERMANENT, destFilename);

      if (noteExists(destAbs)) {
        return {
          content: [
            { type: 'text', text: `Destination already exists: ${relativePath(destAbs)}` },
          ],
        };
      }

      writeNote(
        destAbs,
        buildNote({ title: finalTitle, date: todayISO(), tags: finalTags }, finalContent),
      );

      // Remove the fleeting note after successful write
      const { unlinkSync } = await import('fs');
      unlinkSync(srcAbs);

      return {
        content: [
          {
            type: 'text',
            text: `Processed: ${relPath} → ${relativePath(destAbs)}`,
          },
        ],
      };
    },
  );

  server.tool(
    'update_note',
    'Replace the body of an existing note while preserving its frontmatter. Use this to refine or expand a note\'s content.',
    {
      path: z.string().describe('Relative path to the note'),
      content: z.string().describe('New body content (frontmatter is preserved)'),
    },
    async ({ path: relPath, content }) => {
      const filePath = absolutePath(relPath);
      if (!noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note not found: ${relPath}` }] };
      }
      const raw = readNote(filePath);
      const { frontmatter } = parseNote(raw);
      writeNote(filePath, buildNote(frontmatter, content));
      return {
        content: [{ type: 'text', text: `Updated: ${relPath}` }],
      };
    },
  );
}
