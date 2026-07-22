# Setup TODO

## 1. Connect Claude Desktop (stdio)

Add the server to `%APPDATA%\Claude\claude_desktop_config.json`:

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

Restart Claude Desktop. The 14 Zettelkasten tools should appear in the tool picker.

---

## 2. Set up the HTTP server for mobile access

### 2a. Create your `.env` file

```
cp .env.example .env
```

Edit `.env` and set `MCP_API_KEY` to a long random string (e.g. output of `openssl rand -hex 32`).

### 2b. Install Docker Desktop

Download from <https://www.docker.com/products/docker-desktop/> if not already installed.

### 2c. Start the container

```
docker compose up -d --build
```

Verify it's running:

```
docker compose logs -f
```

Expected output: `MCP server listening on port 3000`

---

## 3. Set up Tailscale Funnel for remote access

### 3a. Install Tailscale on the desktop

Download from <https://tailscale.com/download> and log in.

### 3b. Expose the server over HTTPS

```
tailscale funnel --bg 3000
```

`--bg` persists the config across reboots. Verify with `tailscale funnel status` — it should show `/ proxy http://127.0.0.1:3000`. Note the public URL (`https://<machine>.<tailnet>.ts.net`).

The phone does not need Tailscale installed — Funnel exposes the URL to the public internet, gated by the API key.

---

## 4. Connect Claude mobile

In the Claude app:

1. Settings → MCP Servers → Add server
2. URL: `https://<machine>.<tailnet>.ts.net/mcp`
3. Auth header: `Authorization: Bearer <your MCP_API_KEY>`

---

## 5. Smoke test

After connecting, ask Claude:

> "Capture a fleeting note titled 'test idea' with content 'this is a test'"

Then verify `C:\mind\Fleeting\test-idea.md` exists with correct frontmatter.

---

## 6. Optional: auto-start the container on boot

Docker Desktop → Settings → General → "Start Docker Desktop when you log in" ✓

The container already has `restart: unless-stopped` in `docker-compose.yml`, so it will start automatically with Docker.
