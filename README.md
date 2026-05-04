# mcp-obsidian-zettelkasten

An MCP (Model Context Protocol) server that gives Claude direct read/write access to an Obsidian vault organized as a Zettelkasten. Supports two transports: stdio for Claude Desktop, and Streamable HTTP (via Docker + Tailscale Funnel) for Claude mobile. When you ask Claude to capture a fleeting thought, summarize a source, or create a permanent note, it uses your vault's templates, automatically finds related notes by tag and link graph traversal, and adds bidirectional wikilinks — keeping your knowledge graph connected without manual effort.

## Features

- **14 Zettelkasten tools** covering the full capture → process → connect workflow
- **Dual transport**: stdio for Claude Desktop, HTTP for Claude mobile
- **Template-aware**: reads your `Templates/` folder and fills in structured fields
- **Auto-linking**: finds related notes (2-level graph traversal) and adds bidirectional `[[wikilinks]]` on every capture
- **Atomic writes**: all file operations are `.tmp` → rename to avoid corrupting the vault during Obsidian Sync

## Vault layout

```
<vault>/
├── Fleeting\    ← inbox; quick captures land here
├── Literature\  ← source-based notes (articles, books, videos)
├── Permanent\   ← atomic zettels + Maps of Content
└── Templates\   ← Fleeting Template.md, Literature Template.md, Permanent Template.md
```

## Tools

| Tool | Phase | Description |
|---|---|---|
| `capture_fleeting_note` | Capture | Quick idea → `Fleeting/` |
| `create_literature_note` | Capture | Source note → `Literature/` |
| `create_permanent_note` | Create | Atomic zettel → `Permanent/` |
| `create_moc` | Create | Map of Content → `Permanent/` |
| `list_inbox` | Review | List all `Fleeting/` notes |
| `process_fleeting_note` | Review | Promote fleeting → permanent, deletes original |
| `update_note` | Review | Rewrite note body, preserve frontmatter |
| `link_notes` | Connect | Append `[[wikilink]]` to a note |
| `get_backlinks` | Connect | Find all notes linking to a note |
| `find_related_notes` | Connect | Notes sharing tags or backlinks |
| `get_note` | Navigate | Read full note content + frontmatter |
| `search_vault` | Navigate | Full-text search with excerpts |
| `list_tags` | Navigate | All tags with usage counts |
| `get_notes_by_tag` | Navigate | Filter notes by tag |

## Setup

### Prerequisites

- Node.js 20+
- An Obsidian vault with `Fleeting/`, `Literature/`, `Permanent/`, and `Templates/` folders

### Claude Desktop (stdio)

```bash
npm install
npm run build
```

Add to `%APPDATA%\Claude\claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "obsidian-zettelkasten": {
      "command": "node",
      "args": ["C:\\path\\to\\mcp-obsidian-zettelkasten\\dist\\index.js"],
      "env": { "VAULT_PATH": "C:\\path\\to\\your\\vault" }
    }
  }
}
```

Restart Claude Desktop. The tools will appear in the tool picker.

### Claude mobile (HTTP via Docker + Tailscale)

1. Copy `.env.example` to `.env` and set `MCP_API_KEY` to a random secret
2. Start the container: `docker compose up -d --build`
3. Install [Tailscale](https://tailscale.com/download) on desktop and phone, sign in with the same account
4. Run `tailscale funnel --bg 3000` to expose the server over HTTPS
5. In claude.ai (mobile browser) → Settings → Integrations → Add:
   - URL: `https://<your-machine>.ts.net/mcp?key=<your MCP_API_KEY>`

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `VAULT_PATH` | No | `C:\mind` | Absolute path to Obsidian vault |
| `MCP_API_KEY` | Yes (HTTP only) | — | Bearer token for HTTP auth |
| `PORT` | No | `3000` | HTTP server port |
