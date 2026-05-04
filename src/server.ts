import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { registerAllTools } from './tools/index.js';
import express, { type Request, type Response } from 'express';
import { randomUUID } from 'crypto';

const API_KEY = process.env.MCP_API_KEY;
const PORT = parseInt(process.env.PORT ?? '3000', 10);

if (!API_KEY) {
  console.error('MCP_API_KEY environment variable is required');
  process.exit(1);
}

function createServer(): McpServer {
  const server = new McpServer({ name: 'obsidian-zettelkasten', version: '1.0.0' });
  registerAllTools(server);
  return server;
}

const app = express();
app.use(express.json());

// Verify bearer token or query param key on all /mcp requests
app.use('/mcp', (req: Request, res: Response, next) => {
  const auth = req.headers.authorization;
  const queryKey = req.query.key;
  if (auth === `Bearer ${API_KEY}` || queryKey === API_KEY) {
    next();
    return;
  }
  res.status(401).json({ error: 'Unauthorized' });
});

// Session store: sessionId → transport
const sessions = new Map<string, StreamableHTTPServerTransport>();

app.post('/mcp', async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;

  if (sessionId && sessions.has(sessionId)) {
    const transport = sessions.get(sessionId)!;
    await transport.handleRequest(req, res, req.body);
    return;
  }

  // New session
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
  });

  const server = createServer();
  await server.connect(transport);

  transport.onclose = () => {
    if (transport.sessionId) sessions.delete(transport.sessionId);
  };

  await transport.handleRequest(req, res, req.body);

  if (transport.sessionId) {
    sessions.set(transport.sessionId, transport);
  }
});

app.get('/mcp', async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;
  if (!sessionId || !sessions.has(sessionId)) {
    res.status(400).json({ error: 'Invalid or missing session ID' });
    return;
  }
  await sessions.get(sessionId)!.handleRequest(req, res);
});

app.delete('/mcp', async (req: Request, res: Response) => {
  const sessionId = req.headers['mcp-session-id'] as string | undefined;
  if (!sessionId || !sessions.has(sessionId)) {
    res.status(400).json({ error: 'Invalid or missing session ID' });
    return;
  }
  await sessions.get(sessionId)!.handleRequest(req, res);
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.listen(PORT, () => {
  console.log(`MCP server listening on port ${PORT}`);
});
