// Reserve stdout for MCP messages.
console.log = console.info = console.debug = console.error;
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const server = require('./mcp_server')();
server.connect(new StdioServerTransport()).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
