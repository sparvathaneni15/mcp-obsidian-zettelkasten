import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerCaptureTools } from './capture.js';
import { registerCreateTools } from './create.js';
import { registerReadTools } from './read.js';
import { registerConnectTools } from './connect.js';
import { registerProcessTools } from './process.js';

export function registerAllTools(server: McpServer): void {
  registerCaptureTools(server);
  registerCreateTools(server);
  registerReadTools(server);
  registerConnectTools(server);
  registerProcessTools(server);
}
