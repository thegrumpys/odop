const path = require('path');
const { createRequire } = require('module');

const root = path.resolve(__dirname, '..');
const clientRequire = createRequire(path.join(root, 'client/package.json'));
const babel = clientRequire('@babel/core');
// Only compile application sources; leave installed dependencies to Node.
const compile = require.extensions['.js'];
function compileClient(module, filename) {
  if (!filename.startsWith(path.join(root, 'client/src') + path.sep)) {
    return compile(module, filename);
  }
  const { code } = babel.transformFileSync(filename, {
    babelrc: false,
    configFile: false,
    presets: [
      [clientRequire.resolve('@babel/preset-env'), { targets: { node: '20' } }],
      [clientRequire.resolve('@babel/preset-react'), { runtime: 'automatic' }],
    ],
  });
  module._compile(code, filename);
}
require.extensions['.js'] = compileClient;
require.extensions['.jsx'] = compileClient;
process.env.NODE_ENV = 'test';
process.env.REACT_APP_ENABLE_DB = 'false';
const { JSDOM } = clientRequire('jsdom');
const dom = new JSDOM('', { url: 'http://localhost/' });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;

const store = require('../client/src/store/store').default;
module.exports = store;
