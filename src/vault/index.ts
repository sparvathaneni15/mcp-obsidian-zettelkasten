import fs from 'fs';
import path from 'path';

export const VAULT_PATH = process.env.VAULT_PATH ?? 'C:\\mind';

export const FOLDERS = {
  FLEETING: 'Fleeting',
  LITERATURE: 'Literature',
  PERMANENT: 'Permanent',
  TEMPLATES: 'Templates',
} as const;

export type FolderName = (typeof FOLDERS)[keyof typeof FOLDERS];

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function noteFilename(title: string): string {
  return `${slugify(title)}.md`;
}

export function notePath(folder: string, filename: string): string {
  return path.join(VAULT_PATH, folder, filename);
}

export function relativePath(absPath: string): string {
  return path.relative(VAULT_PATH, absPath).replace(/\\/g, '/');
}

export function absolutePath(relPath: string): string {
  return path.join(VAULT_PATH, relPath);
}

export function readNote(filePath: string): string {
  return fs.readFileSync(filePath, 'utf-8');
}

export function writeNote(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, content, 'utf-8');
  fs.renameSync(tmp, filePath);
}

export function listMarkdownFiles(folder: string): string[] {
  const dir = path.join(VAULT_PATH, folder);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => path.join(dir, f));
}

export function listAllMarkdownFiles(): string[] {
  const results: string[] = [];
  function walk(dir: string): void {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        results.push(full);
      }
    }
  }
  walk(VAULT_PATH);
  return results;
}

export function moveNote(srcPath: string, destPath: string): void {
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.renameSync(srcPath, destPath);
}

export function deleteNote(filePath: string): void {
  fs.unlinkSync(filePath);
}

export function noteExists(filePath: string): boolean {
  return fs.existsSync(filePath);
}

export function readTemplate(templateName: string): string {
  const filePath = path.join(VAULT_PATH, FOLDERS.TEMPLATES, `${templateName}.md`);
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : '';
}
