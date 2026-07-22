import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { registerAllTools } from './tools/index.js';
import express, { type Request, type Response } from 'express';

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

// Minimal request log so failures are attributable to a layer
app.use((req: Request, res: Response, next) => {
  res.on('finish', () => {
    console.log(`${new Date().toISOString()} ${req.method} ${req.path} ${res.statusCode}`);
  });
  next();
});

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

// Stateless: every POST gets a fresh server + transport, torn down when the
// response closes. No session state survives a request, so container restarts
// are invisible to clients.
app.post('/mcp', async (req: Request, res: Response) => {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('Error handling MCP request:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
});

// Stateless transport has no server-initiated streams or sessions to resume/end
const methodNotAllowed = (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed' },
    id: null,
  });
};
app.get('/mcp', methodNotAllowed);
app.delete('/mcp', methodNotAllowed);

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

app.listen(PORT, () => {
  console.log(`MCP server listening on port ${PORT}`);
});
