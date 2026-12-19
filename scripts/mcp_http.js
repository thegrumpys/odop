// Run separately from the website because the calculation runtime installs browser globals.
require('dotenv').config({ quiet: true });
const { randomUUID, timingSafeEqual } = require('node:crypto');
const express = require('express');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { isInitializeRequest } = require('@modelcontextprotocol/sdk/types.js');

const key = Buffer.from(process.env.MCP_API_KEY || '');
if (key.length < 32) throw new Error('Set MCP_API_KEY to a random key of at least 32 bytes');
const publicUrl = process.env.MCP_PUBLIC_URL && new URL(process.env.MCP_PUBLIC_URL);
if (publicUrl && publicUrl.protocol !== 'https:') throw new Error('MCP_PUBLIC_URL requires HTTPS');
const createMcpServer = require('./mcp_server');
const app = express();
const sessions = new Map();
const idleTimeout = 30 * 60 * 1000;

app.disable('x-powered-by');
// Public deployments must sit behind a trusted TLS-terminating proxy.
if (publicUrl) app.set('trust proxy', 1);
app.use('/mcp', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (publicUrl && !req.secure) return res.sendStatus(403);
  const host = req.get('host');
  const origin = req.get('origin');
  const validHost = publicUrl ? host === publicUrl.host : /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  if (!validHost || (origin && origin !== (publicUrl ? publicUrl.origin : 'http://' + host))) {
    return res.sendStatus(403);
  }
  const bearer = /^Bearer (\S+)$/i.exec(req.get('authorization') || '');
  const supplied = Buffer.from(req.get('x-api-key') || bearer?.[1] || '');
  if (supplied.length !== key.length || !timingSafeEqual(supplied, key)) {
    return res.set('WWW-Authenticate', 'Bearer realm="odop"').sendStatus(401);
  }
  next();
});

app.all('/mcp', express.json({ limit: '128kb' }), async (req, res) => {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) {
    return res.set('Allow', 'POST, GET, DELETE').sendStatus(405);
  }
  const id = req.get('mcp-session-id');
  let session = sessions.get(id);
  if (!session) {
    if (id) return res.sendStatus(404);
    if (req.method !== 'POST' || !isInitializeRequest(req.body)) return res.sendStatus(400);
    if (sessions.size >= 32) return res.set('Retry-After', '60').sendStatus(503);
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: randomUUID,
      enableJsonResponse: true,
      onsessioninitialized: sessionId => sessions.set(sessionId, session)
    });
    session = { server, transport };
    server.server.onclose = () => sessions.delete(transport.sessionId);
    await server.connect(transport);
  }
  session.lastUsed = Date.now();
  await session.transport.handleRequest(req, res, req.body);
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.sendStatus(error.status === 413 ? 413 : error.status === 400 ? 400 : 500);
});

setInterval(() => {
  for (const session of sessions.values()) {
    if (Date.now() - session.lastUsed >= idleTimeout) session.server.close().catch(console.error);
  }
}, 60000).unref();

const listener = app.listen(Number(process.env.PORT || 5001), publicUrl ? '0.0.0.0' : '127.0.0.1', error => {
  if (error) throw error;
  console.log('ODOP MCP listening on port ' + listener.address().port);
});
