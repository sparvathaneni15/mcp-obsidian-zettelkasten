import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  FOLDERS,
  absolutePath,
  listMarkdownFiles,
  listAllMarkdownFiles,
  noteExists,
  readNote,
  relativePath,
  VAULT_PATH,
} from '../vault/index.js';
import { parseNote } from '../vault/frontmatter.js';
import { searchVault } from '../vault/search.js';
import fs from 'fs';
import path from 'path';

export function registerReadTools(server: McpServer): void {
  server.tool(
    'get_note',
    'Read the full content and metadata of a note by its relative path (e.g. "Permanent/my-note.md").',
    {
      path: z.string().describe('Relative path to the note within the vault'),
    },
    async ({ path: relPath }) => {
      const filePath = absolutePath(relPath);
      if (!noteExists(filePath)) {
        return { content: [{ type: 'text', text: `Note not found: ${relPath}` }] };
      }
      const raw = readNote(filePath);
      const { frontmatter, body } = parseNote(raw);
      const result = {
        path: relPath,
        frontmatter,
        body,
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.tool(
    'list_inbox',
    'List all notes in the Fleeting (inbox) folder — the starting point for the daily review workflow.',
    {},
    async () => {
      const files = listMarkdownFiles(FOLDERS.FLEETING);
      if (files.length === 0) {
        return { content: [{ type: 'text', text: 'Inbox is empty.' }] };
      }
      const notes = files.map((f) => {
        try {
          const raw = readNote(f);
          const { frontmatter, body } = parseNote(raw);
          return {
            path: relativePath(f),
            title: frontmatter.title || path.basename(f, '.md'),
            date: frontmatter.date,
            tags: frontmatter.tags,
            preview: body.slice(0, 100).replace(/\n+/g, ' ').trim(),
          };
        } catch {
          return { path: relativePath(f), title: path.basename(f, '.md') };
        }
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(notes, null, 2) }],
      };
    },
  );

  server.tool(
    'search_vault',
    'Full-text search across the entire vault. Returns matching notes with title, path, and a relevant excerpt. Title and tag matches score higher than body matches.',
    {
      query: z.string().describe('Search terms'),
    },
    async ({ query }) => {
      const results = searchVault(query);
      if (results.length === 0) {
        return { content: [{ type: 'text', text: `No results for: "${query}"` }] };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
      };
    },
  );

  server.tool(
    'list_tags',
    'Aggregate all tags used across the vault, with a count of how many notes use each tag.',
    {},
    async () => {
      const files = listAllMarkdownFiles();
      const tagCounts: Record<string, number> = {};
      for (const f of files) {
        try {
          const { frontmatter } = parseNote(readNote(f));
          for (const tag of frontmatter.tags) {
            tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
          }
        } catch {
          // skip
        }
      }
      const sorted = Object.entries(tagCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([tag, count]) => ({ tag, count }));
      return {
        content: [{ type: 'text', text: JSON.stringify(sorted, null, 2) }],
      };
    },
  );

  server.tool(
    'get_notes_by_tag',
    'Find all notes that have a specific tag.',
    {
      tag: z.string().describe('Tag to filter by (without the # prefix)'),
    },
    async ({ tag }) => {
      const files = listAllMarkdownFiles();
      const matches: Array<{ path: string; title: string; date: string }> = [];
      for (const f of files) {
        try {
          const { frontmatter } = parseNote(readNote(f));
          if (frontmatter.tags.includes(tag)) {
            matches.push({
              path: relativePath(f),
              title: frontmatter.title || path.basename(f, '.md'),
              date: frontmatter.date,
            });
          }
        } catch {
          // skip
        }
      }
      if (matches.length === 0) {
        return { content: [{ type: 'text', text: `No notes found with tag: "${tag}"` }] };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(matches, null, 2) }],
      };
    },
  );
}
