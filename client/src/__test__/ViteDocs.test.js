/** @jest-environment node */

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

test('Vite serves the Help Index at its directory URLs', async () => {
  // Run Vite with Node's ESM loader outside Jest's CommonJS transforms.
  const testFile = resolve(__dirname, '../../test/vite-docs.test.mjs');
  try {
    await promisify(execFile)(process.execPath, ['--test', testFile], { timeout: 20000 });
  } catch (error) {
    assert.fail([error.stdout, error.stderr].filter(Boolean).join('\n') || error.message);
  }
}, 25000);
