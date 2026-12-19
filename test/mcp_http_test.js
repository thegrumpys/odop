const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

describe('ODOP MCP over Streamable HTTP', function () {
  this.timeout(20000);
  const key = randomBytes(32).toString('hex');
  const headers = { 'X-API-Key': key };
  let child;
  let url;

  async function launch(publicUrl = '') {
    const child = spawn(process.execPath, [require.resolve('../scripts/mcp_http')], {
      env: { ...process.env, PORT: '0', MCP_PUBLIC_URL: publicUrl, MCP_API_KEY: key },
      stdio: ['ignore', 'pipe', 'inherit']
    });
    return new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', code => reject(new Error('HTTP server exited with ' + code)));
      child.stdout.on('data', chunk => {
        const match = /listening on port (\d+)/.exec(chunk.toString());
        if (match) {
          const url = new URL('http://127.0.0.1:' + match[1] + '/mcp');
          resolve({ child, url });
        }
      });
    });
  }
  before(async () => {
    ({ child, url } = await launch());
  });
  after(() => { child?.kill(); });

  it('requires authentication and rejects foreign origins and unknown sessions', async () => {
    const status = async h => (await fetch(url, { headers: h })).status;
    assert.equal(await status({}), 401);
    assert.equal(await status({ 'X-API-Key': '0'.repeat(64) }), 401);
    assert.equal(await status({ ...headers, Origin: 'https://example.org' }), 403);
    assert.equal(await status(headers), 400);
    assert.equal(await status({ ...headers, 'Mcp-Session-Id': 'expired' }), 404);
  });

  it('checks the proxy protocol and host in public mode', async () => {
    const remote = await launch('https://mcp.example.org');
    function status(extra) {
      return new Promise((resolve, reject) => {
        http.get(remote.url, { headers: { ...headers, Host: 'mcp.example.org', ...extra } }, res => {
          res.resume();
          resolve(res.statusCode);
        }).on('error', reject);
      });
    }
    try {
      assert.equal(await status({}), 403);
      assert.equal(await status({ 'X-Forwarded-Proto': 'https', Host: 'other.example.org' }), 403);
      assert.equal(await status({ 'X-Forwarded-Proto': 'https', 'Mcp-Session-Id': 'expired' }), 404);
    } finally {
      remote.child.kill();
    }
  });

  it('serves tools and the panel and isolates concurrent clients', async () => {
    const connect = async credentials => {
      const client = new Client({ name: 'test', version: '1' });
      const transport = new StreamableHTTPClientTransport(url, { requestInit: { headers: credentials } });
      await client.connect(transport);
      return { client, transport };
    };
    const [a, b] = await Promise.all([connect(headers), connect({ Authorization: 'Bearer ' + key })]);
    const call = (peer, name, args) => peer.client.callTool({ name, arguments: args });
    try {
      assert.notEqual(a.transport.sessionId, b.transport.sessionId);
      const tools = (await a.client.listTools()).tools;
      assert.deepEqual(tools.map(t => t.name).sort(), ['odop_design', 'odop_eqnset', 'odop_init', 'odop_trade']);
      const uri = tools.find(t => t.name === 'odop_design')._meta.ui.resourceUri;
      assert.match((await a.client.readResource({ uri })).contents[0].text, /ODOP design/);
      const start = await call(a, 'odop_design', { type: 'Spring/Compression' });
      const { designId } = start.structuredContent;
      const other = await call(b, 'odop_design', { designId });
      assert.equal(other.isError, true);
      const box = await call(b, 'odop_eqnset', { type: 'Solid', independentVariables: { Length: 2, Width: 3, Height: 4 } });
      assert.equal(box.structuredContent.dependentVariables.Volume.value, 24);
      const search = await call(a, 'odop_design', { designId, operations: [{ op: 'search' }] });
      assert.equal(search.structuredContent.type, 'Spring/Compression');
      const trade = await call(a, 'odop_trade', { designId, alternatives: [[{ op: 'constraint', name: 'Rate', min: 1 }]] });
      assert.equal(trade.structuredContent.trials.length, 1);
      const id = a.transport.sessionId;
      await a.transport.terminateSession();
      assert.equal((await fetch(url, { headers: { ...headers, 'Mcp-Session-Id': id } })).status, 404);
      assert.equal((await call(b, 'odop_init', { type: 'Solid' })).structuredContent.type, 'Solid');
    } finally {
      await Promise.all([a.client.close(), b.client.close()]);
    }
  });
});
