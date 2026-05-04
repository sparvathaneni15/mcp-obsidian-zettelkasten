import matter from 'gray-matter';

export interface NoteFrontmatter {
  title: string;
  date: string;
  tags: string[];
  source?: string;
  author?: string;
  [key: string]: unknown;
}

export interface ParsedNote {
  frontmatter: NoteFrontmatter;
  body: string;
}

export function parseNote(content: string): ParsedNote {
  const { data, content: body } = matter(content);
  return {
    frontmatter: {
      title: String(data.title ?? ''),
      date: String(data.date ?? ''),
      tags: Array.isArray(data.tags) ? data.tags : [],
      ...data,
    },
    body: body.trim(),
  };
}

export function buildNote(frontmatter: Record<string, unknown>, body: string): string {
  return matter.stringify(`\n${body}`, frontmatter);
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
