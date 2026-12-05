import { join } from 'node:path';
import MagicString from 'magic-string';
import serveStatic from 'serve-static';
import { defineConfig, loadEnv, transformWithOxc } from 'vite';
import react from '@vitejs/plugin-react';
import commonjs from 'vite-plugin-commonjs';

const clientKeys = [
  'REACT_APP_NODE_ENV',
  'REACT_APP_DESIGN_TYPES',
  'REACT_APP_DESIGN_TYPE',
  'REACT_APP_DESIGN_NAME',
  'REACT_APP_DESIGN_UNITS',
  'REACT_APP_DESIGN_VIEW',
  'REACT_APP_SESSION_REFRESH',
  'REACT_APP_ENABLE_DB',
  'REACT_APP_ENABLE_ANALYTICS',
  'REACT_APP_GA_ID',
  'REACT_APP_GA_ADS_ID',
  'REACT_APP_GA_CONVERSION_EVENT',
  'REACT_APP_ENABLE_CAD_VIEW_MODEL',
];

const appSource = /\/src\/.*\.jsx?$/;

const docsIndex = {
  name: 'odop-docs-index',
  configureServer(server) {
    const { publicDir } = server.config;
    if (publicDir) {
      // Serve Harp directory indexes before Vite falls back to the app page.
      server.middlewares.use('/docs', serveStatic(join(publicDir, 'docs')));
    }
  },
};

const legacyJSX = {
  name: 'odop-legacy-jsx',
  enforce: 'pre',
  transform(code, id) {
    if (!appSource.test(id) || id.includes('/node_modules/')) return;
    return transformWithOxc(code, id, { lang: 'jsx', jsx: { runtime: 'automatic' } });
  },
};

// The solver and UI read design modules and data tables synchronously.
const designModuleInterop = {
  name: 'odop-design-module-interop',
  transform(code, id) {
    if (!appSource.test(id)) return;
    const imports = new Set();
    const jsonImports = new Set();
    const source = new MagicString(code);
    const dynamicImport = /import \* as (__dynamic_require2import__\d+__\d+) from '([^']+)';/g;
    for (const { 0: statement, 1: name, 2: path, index } of code.matchAll(dynamicImport)) {
      if (imports.has(name)) {
        source.remove(index, index + statement.length);
      } else {
        imports.add(name);
        if (path.endsWith('.json')) jsonImports.add(name);
      }
    }
    // require(json) returned the JSON object itself, or the array for a table.
    for (const { 0: statement, 1: name, index } of code.matchAll(/return (__dynamic_require2import__\d+__\d+);/g)) {
      if (jsonImports.has(name)) source.overwrite(index, index + statement.length, `return ${name}.default;`);
    }
    if (source.hasChanged()) return { code: source.toString(), map: source.generateMap({ hires: true }) };
  },
};

// The Heroku buildpack injects double-quote-escaped JSON into this slot at dyno boot.
const runtimeEnvSlot = {
  name: 'odop-heroku-runtime-env-slot',
  generateBundle(_options, bundle) {
    for (const output of Object.values(bundle)) {
      if (output.type !== 'chunk') continue;
      const slot = /([`'"])(\{\{REACT_APP_VARS_AS_JSON_+\}\})\1/g;
      output.code = output.code.replace(slot, '"$2"');
    }
  },
};

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'REACT_APP_');
  const nodeEnv = command === 'build' ? 'production' : 'development';
  // Heroku may pass NODE_ENV=staging to the build process.
  process.env.NODE_ENV = nodeEnv;
  const clientEnv = { NODE_ENV: nodeEnv };
  for (const key of clientKeys) {
    if (env[key] !== undefined) clientEnv[key] = env[key];
  }

  return {
    plugins: [docsIndex, legacyJSX, commonjs(), designModuleInterop, react(), runtimeEnvSlot],
    define: { 'process.env': JSON.stringify(clientEnv) },
    // The dependency scanner cannot parse the app's JSX in .js files.
    optimizeDeps: {
      noDiscovery: true,
      include: [
        '@mars/heroku-js-runtime-env', 'axios', 'jszip', 'path-browserify', 'react',
        'react-beforeunload', 'react-bootstrap', 'react-bootstrap/AccordionButton',
        'react-bootstrap/Alert', 'react-dom/client', 'react-redux', 'react-router-dom',
        'react/jsx-runtime', 'react/jsx-dev-runtime', 'redux',
      ],
    },
    server: {
      port: 3000,
      open: true,
      proxy: { '/api': 'http://localhost:5000' },
    },
    build: {
      outDir: 'build',
      sourcemap: true,
      rolldownOptions: {
        output: {
          entryFileNames: 'static/js/[name]-[hash].js',
          chunkFileNames: 'static/js/[name]-[hash].js',
          assetFileNames: 'static/[ext]/[name]-[hash][extname]',
        },
      },
    },
  };
});
