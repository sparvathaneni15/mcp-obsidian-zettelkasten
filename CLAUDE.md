# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install          # install dependencies
npm run build        # compile TypeScript → dist/
npm run dev          # run stdio server with hot-reload (for Claude Desktop dev)
npm run dev:http     # run HTTP server with hot-reload (for remote access dev)
npm run start        # run compiled stdio server
npm run start:http   # run compiled HTTP server
docker compose up -d --build   # build image and start HTTP server in background
docker compose logs -f         # tail container logs
docker compose down            # stop container
```

## Architecture

Dual-transport MCP server. Both transports share the same tool registry (`src/tools/`); only the entry point differs.

| Transport | Entry point | Used by |
|---|---|---|
| stdio | `src/index.ts` | Claude Desktop (spawns as subprocess) |
| Streamable HTTP | `src/server.ts` | Claude mobile via Tailscale Funnel |

The HTTP transport is **stateless**: every POST to `/mcp` creates a fresh `McpServer` + transport pair that is torn down when the response closes. There is no session store, so container restarts are invisible to clients. GET/DELETE on `/mcp` return 405.

### Layer structure

```
src/
├── vault/
│   ├── index.ts       # VAULT_PATH, file I/O (read/write/move/delete), slug generation
│   ├── frontmatter.ts # gray-matter parse/stringify wrappers, todayISO()
│   └── search.ts      # full-text search (searchVault), backlink grep (getBacklinks)
└── tools/
    ├── index.ts       # registerAllTools() — wires all tools into an McpServer instance
    ├── capture.ts     # capture_fleeting_note, create_literature_note
    ├── create.ts      # create_permanent_note, create_moc
    ├── read.ts        # get_note, list_inbox, search_vault, list_tags, get_notes_by_tag
    ├── connect.ts     # link_notes, get_backlinks, find_related_notes
    └── process.ts     # process_fleeting_note, update_note
```

### Vault layout (C:\mind)

```
C:\mind\
├── Fleeting\    ← inbox; capture_fleeting_note writes here
├── Literature\  ← source-based notes; create_literature_note writes here
├── Permanent\   ← atomic zettels + MOCs; create_permanent_note / create_moc write here
└── Templates\   ← read-only; not written by MCP tools
```

All file writes are atomic (write to `.tmp`, then `fs.renameSync`) to avoid corrupting the vault if Obsidian Sync is active.

Note filenames are kebab-case slugs derived from the title (e.g. `My Note Title` → `my-note-title.md`).

### Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `VAULT_PATH` | No | `C:\mind` | Absolute path to Obsidian vault |
| `MCP_API_KEY` | Yes (HTTP only) | — | Bearer token for HTTP auth |
| `PORT` | No | `3000` | HTTP server port |

Copy `.env.example` to `.env` and set `MCP_API_KEY` before running Docker.

## Connecting clients

### Claude Desktop (stdio)

Add to `%APPDATA%\Claude\claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "obsidian-zettelkasten": {
      "command": "node",
      "args": ["C:\\path\\to\\mcp-obsidian-zettelkasten\\dist\\index.js"],
      "env": { "VAULT_PATH": "C:\\mind" }
    }
  }
}
```

Run `npm run build` first. Restart Claude Desktop after editing the config.

### Claude mobile (HTTP via Tailscale Funnel)

1. Install Tailscale on the desktop and log in.
2. Start the Docker container: `docker compose up -d --build`
3. Expose the server over public HTTPS: `tailscale funnel --bg 3000` (`--bg` persists across reboots; verify with `tailscale funnel status` — it must proxy to port 3000).
4. In the Claude mobile app, add a remote MCP server:
   - URL: `https://<machine>.<tailnet>.ts.net/mcp`
   - Auth header: `Authorization: Bearer <your MCP_API_KEY>`

The phone does not need Tailscale — Funnel exposes the URL to the public internet, gated only by the API key.

## Tools reference

| Tool | Phase | Description |
|---|---|---|
| `capture_fleeting_note` | Capture | Quick idea → `Fleeting/` |
| `create_literature_note` | Capture | Source note → `Literature/` |
| `create_permanent_note` | Create | Atomic zettel → `Permanent/` |
| `create_moc` | Create | Map of Content → `Permanent/` |
| `list_inbox` | Review | List all `Fleeting/` notes |
| `process_fleeting_note` | Review | Promote fleeting → permanent (deletes original) |
| `update_note` | Review | Rewrite note body, preserve frontmatter |
| `link_notes` | Connect | Append `[[wikilink]]` to a note |
| `get_backlinks` | Connect | Find all notes linking to a note |
| `find_related_notes` | Connect | Notes sharing tags or backlinks |
| `get_note` | Navigate | Read full note content + frontmatter |
| `search_vault` | Navigate | Full-text search with excerpts |
| `list_tags` | Navigate | All tags with usage counts |
| `get_notes_by_tag` | Navigate | Filter notes by tag |
