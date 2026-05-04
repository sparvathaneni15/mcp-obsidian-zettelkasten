import fs from 'fs';
import path from 'path';
import { listAllMarkdownFiles, relativePath, absolutePath } from './index.js';
import { parseNote } from './frontmatter.js';

export interface SearchResult {
  path: string;
  title: string;
  excerpt: string;
}

export function searchVault(query: string): SearchResult[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const files = listAllMarkdownFiles();
  const scored: Array<SearchResult & { score: number }> = [];

  for (const file of files) {
    try {
      const raw = fs.readFileSync(file, 'utf-8');
      const { frontmatter, body } = parseNote(raw);
      const titleLower = frontmatter.title.toLowerCase();
      const bodyLower = body.toLowerCase();
      const tagStr = frontmatter.tags.join(' ').toLowerCase();

      let score = 0;
      let firstBodyMatchIdx = -1;

      for (const term of terms) {
        if (titleLower.includes(term)) score += 3;
        if (tagStr.includes(term)) score += 2;
        const idx = bodyLower.indexOf(term);
        if (idx !== -1) {
          score += 1;
          if (firstBodyMatchIdx === -1) firstBodyMatchIdx = idx;
        }
      }

      if (score > 0) {
        let excerpt = '';
        if (firstBodyMatchIdx !== -1) {
          const start = Math.max(0, firstBodyMatchIdx - 60);
          const end = Math.min(body.length, firstBodyMatchIdx + 100);
          excerpt = body.slice(start, end).replace(/\n+/g, ' ').trim();
        } else {
          excerpt = body.slice(0, 120).replace(/\n+/g, ' ').trim();
        }
        scored.push({
          path: relativePath(file),
          title: frontmatter.title || path.basename(file, '.md'),
          excerpt,
          score,
        });
      }
    } catch {
      // skip unreadable files
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .map(({ path, title, excerpt }) => ({ path, title, excerpt }));
}

export function getBacklinks(targetRelPath: string): SearchResult[] {
  const noteName = path.basename(targetRelPath, '.md');
  const wikilinkPattern = new RegExp(`\\[\\[${escapeRegex(noteName)}(\\|[^\\]]+)?\\]\\]`, 'i');

  const files = listAllMarkdownFiles();
  const results: SearchResult[] = [];

  for (const file of files) {
    try {
      const raw = fs.readFileSync(file, 'utf-8');
      if (wikilinkPattern.test(raw)) {
        const { frontmatter, body } = parseNote(raw);
        const matchIdx = raw.search(wikilinkPattern);
        const start = Math.max(0, matchIdx - 60);
        const end = Math.min(raw.length, matchIdx + 100);
        results.push({
          path: relativePath(file),
          title: frontmatter.title || path.basename(file, '.md'),
          excerpt: raw.slice(start, end).replace(/\n+/g, ' ').trim(),
        });
      }
    } catch {
      // skip unreadable files
    }
  }

  return results;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface RelatedNote {
  path: string;
  title: string;
  name: string;
}

function extractWikilinks(body: string): string[] {
  const matches = [...body.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)];
  return matches.map((m) => m[1].trim().toLowerCase().replace(/\s+/g, '-'));
}

function buildNameIndex(): Map<string, string> {
  const index = new Map<string, string>();
  for (const f of listAllMarkdownFiles()) {
    index.set(path.basename(f, '.md').toLowerCase(), relativePath(f));
  }
  return index;
}

export function findRelatedNotes(relPath: string): RelatedNote[] {
  const filePath = absolutePath(relPath);
  if (!fs.existsSync(filePath)) return [];

  const { frontmatter, body: originBody } = parseNote(fs.readFileSync(filePath, 'utf-8'));
  const targetTags = new Set(frontmatter.tags);
  const targetName = path.basename(relPath, '.md');
  const nameIndex = buildNameIndex();

  const scored = new Map<string, { note: RelatedNote; score: number }>();

  function scoreFile(f: string, depthPenalty: number): void {
    const fRel = relativePath(f);
    if (fRel === relPath) return;
    try {
      const raw = fs.readFileSync(f, 'utf-8');
      const { frontmatter: fm } = parseNote(raw);
      let score = 0;
      for (const tag of fm.tags) if (targetTags.has(tag)) score += 2;
      if (raw.includes(`[[${targetName}]]`)) score += 3;
      if (score > 0) {
        score -= depthPenalty;
        const name = path.basename(fRel, '.md');
        const existing = scored.get(fRel);
        if (!existing || score > existing.score) {
          scored.set(fRel, { note: { path: fRel, title: fm.title || name, name }, score });
        }
      }
    } catch { /* skip */ }
  }

  // Level 1: all files against the origin note's tags
  for (const f of listAllMarkdownFiles()) scoreFile(f, 0);

  // Level 2: follow wikilinks out of level-1 matches and score their neighbors
  const level1Paths = new Set([...scored.keys()]);
  for (const l1Rel of level1Paths) {
    try {
      const { body } = parseNote(fs.readFileSync(absolutePath(l1Rel), 'utf-8'));
      for (const linkName of extractWikilinks(body)) {
        const resolved = nameIndex.get(linkName);
        if (resolved && !level1Paths.has(resolved)) {
          scoreFile(absolutePath(resolved), 1);
        }
      }
    } catch { /* skip */ }
  }

  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .map((v) => v.note);
}

export function appendWikilinkToNote(absPath: string, linkName: string, sectionHeader?: string): boolean {
  if (!fs.existsSync(absPath)) return false;
  let raw = fs.readFileSync(absPath, 'utf-8');
  if (raw.includes(`[[${linkName}]]`)) return false;

  const header = sectionHeader ?? '## Related';
  if (raw.includes(header)) {
    raw = raw.trimEnd() + `\n- [[${linkName}]]\n`;
  } else {
    raw = raw.trimEnd() + `\n\n${header}\n\n- [[${linkName}]]\n`;
  }
  const tmp = `${absPath}.tmp`;
  fs.writeFileSync(tmp, raw, 'utf-8');
  fs.renameSync(tmp, absPath);
  return true;
}
