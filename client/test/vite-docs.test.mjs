import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const clientRoot = fileURLToPath(new URL('../', import.meta.url));
const helpPage = '<!doctype html><h1>Help Index</h1>';

test('Vite serves the Help Index at its directory URLs', { timeout: 15000 }, async t => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'odop-vite-docs-'));
  let server;
  t.after(async () => {
    try {
      await server?.close();
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  });

  const publicDir = join(temporaryDirectory, 'public');
  const helpDirectory = join(publicDir, 'docs', 'Help');
  await mkdir(helpDirectory, { recursive: true });
  await writeFile(join(helpDirectory, 'index.html'), helpPage);

  server = await createServer({
    root: clientRoot,
    configLoader: 'native',
    publicDir,
    cacheDir: join(temporaryDirectory, 'cache'),
    server: { host: '127.0.0.1', port: 0, strictPort: true, open: false, watch: null },
  });
  await server.listen();
  const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
  const navigate = path => fetch(origin + path, { headers: { Accept: 'text/html' } });

  const explicitPage = await navigate('/docs/Help/index.html');
  assert.equal(explicitPage.status, 200);
  assert.ok((await explicitPage.text()).includes(helpPage), 'The explicit Help Index must serve the fixture');

  for (const [path, finalPath] of [
    ['/docs/Help', '/docs/Help/'],
    ['/docs/Help/', '/docs/Help/'],
    ['/docs/Help?source=menu', '/docs/Help/?source=menu'],
  ]) {
    await t.test(path, async () => {
      const response = await navigate(path);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes(helpPage), `${path} returned HTTP 200 without the Help Index heading`);
      assert.equal(response.url, origin + finalPath);
    });
  }

  await t.test('the login route still serves the app', async () => {
    const response = await navigate('/login');
    assert.equal(response.status, 200);
    assert.match(await response.text(), /id="root"/);
  });
});
