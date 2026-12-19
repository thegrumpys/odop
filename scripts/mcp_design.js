const { randomUUID } = require('node:crypto');
const { z } = require('zod');
const { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } = require('@modelcontextprotocol/ext-apps/server');
const store = require('./client_runtime');
const actions = require('../client/src/store/actions');
const { FIXED, FDCL, CONSTRAINED, MIN, MAX } = require('../client/src/store/actionTypes');

let panelHtml;
const model = () => store.getState().model;
const dispatch = store.dispatch;
const name = z.string().min(1);
const limit = z.number().nullable().optional();
const bounds = z.strictObject({ op: z.literal('constraint'), name, min: limit, max: limit });
const operation = z.discriminatedUnion('op', [
  bounds,
  z.strictObject({ op: z.literal('set'), name, value: z.number() }),
  z.strictObject({ op: z.literal('fix'), name, value: z.number().optional() }),
  z.strictObject({ op: z.literal('free'), name }),
  z.strictObject({ op: z.literal('search') }),
  z.strictObject({ op: z.literal('seek'), name, direction: z.enum(['min', 'max']) })
]);

function restore(state) {
  if (!state) throw new Error('Unknown or expired designId. Open a new design.');
  dispatch(actions.inject(structuredClone(state)));
  dispatch(actions.enableDispatcher());
}

function apply({ op, name, value, direction, min, max }) {
  if (op === 'search') return dispatch(actions.search());
  const s = model().symbol_table.find(entry => entry.name === name);
  if (!s) throw new Error('Unknown variable ' + name);
  if (op === 'set') {
    if (!s.input || typeof s.value !== 'number') throw new Error('Expected numeric input ' + name);
    return dispatch(actions.changeSymbolValue(name, value));
  }
  if (s.type !== 'equationset') throw new Error('Expected equation variable ' + name);
  if (op === 'free') return dispatch(actions.freeSymbolValue(name));
  if (s.lmin & FIXED) throw new Error('Free ' + name + ' first');
  if (op === 'fix') return dispatch(actions.fixSymbolValue(name, value));
  if (op === 'seek') return dispatch(actions.seek(name, direction === 'min' ? MIN : MAX));
  if (min === undefined && max === undefined) throw new Error('Specify min or max');
  for (const [side, level] of [[MIN, min], [MAX, max]]) {
    if (level === undefined) continue;
    dispatch(actions.resetSymbolFlag(name, side, CONSTRAINED | FDCL));
    if (level !== null) {
      dispatch(actions.changeSymbolConstraint(name, side, level));
      dispatch(actions.setSymbolFlag(name, side, CONSTRAINED));
    }
  }
  const updated = model().symbol_table.find(entry => entry.name === name);
  if ((updated.lmin & CONSTRAINED) && (updated.lmax & CONSTRAINED) && updated.cmin > updated.cmax) {
    throw new Error('Minimum exceeds maximum for ' + name);
  }
}

function describe() {
  const units = model().units === 'US' ? 'us' : 'metric';
  const { type, symbol_table, result, system_controls } = model();
  const variables = {};
  for (const s of symbol_table) {
    const { value, input, lmin, lmax } = s;
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Non-finite ' + s.name);
    const calculation = s.type === 'calcinput';
    variables[s.name] = {
      value, units: s.units, input,
      kind: calculation ? 'calculation' : input ? 'independent' : 'dependent',
      ...(!calculation && {
        fixed: Boolean(lmin & FIXED),
        min: lmin & CONSTRAINED ? s.cmin : null,
        max: lmax & CONSTRAINED ? s.cmax : null,
        violation: Math.max(0, s.vmin || 0, s.vmax || 0)
      })
    };
  }
  const objective = result.objective_value;
  if (!Number.isFinite(objective)) throw new Error('Non-finite objective');
  return { designId: randomUUID(), type, units, objective, feasible: objective <= system_controls.objmin,
    termination: result.termination_condition, variables };
}

function reply(result) {
  return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
}

module.exports = function registerDesign(server, defaults, typeSchema) {
  const snapshots = new Map();
  function save(result) {
    snapshots.set(result.designId, structuredClone(store.getState()));
    if (snapshots.size > 100) snapshots.delete(snapshots.keys().next().value);
    return result;
  }

  const uri = 'ui://odop/design.html';
  const designId = z.string().describe('Snapshot returned by odop_design or odop_trade');
  const edits = z.array(operation).max(32).default([]);
  registerAppTool(server, 'odop_design', {
    description: 'Open a design with type and units, or continue with designId alone. Apply operations in order. Use null to clear a bound. Fixing a dependent variable sets a target for Search. Use the returned designId for subsequent edits.',
    inputSchema: z.strictObject({ type: typeSchema.optional(), units: z.enum(['us', 'metric']).optional(),
      designId: designId.optional(), operations: edits }),
    _meta: { ui: { resourceUri: uri } }
  }, ({ type, units, designId, operations }) => {
    if (designId) {
      if (type || units) throw new Error('Supply designId without type or units');
      restore(snapshots.get(designId));
    } else {
      if (!type) throw new Error('Supply type or designId');
      dispatch(actions.inject(defaults));
      dispatch(actions.enableDispatcher());
      dispatch(actions.loadInitialState(type, units === 'metric' ? 'Metric' : 'US'));
    }
    operations.forEach(apply);
    return reply(save(describe()));
  });

  server.registerTool('odop_trade', {
    description: 'Compare alternative sets of variable bounds. Each starts from the same snapshot and runs Search. Continue with any returned designId.',
    inputSchema: z.strictObject({ designId, alternatives: z.array(z.array(bounds).min(1).max(12)).min(1).max(8) })
  }, ({ designId, alternatives }) => {
    const baseline = snapshots.get(designId);
    const trials = alternatives.map(changes => {
      restore(baseline);
      changes.forEach(apply);
      apply({ op: 'search' });
      return save(describe());
    });
    return reply({ trials });
  });

  registerAppResource(server, 'ODOP design', uri, {}, async () => {
    if (!panelHtml) {
      const { outputFiles } = require('esbuild').buildSync({
        entryPoints: [require.resolve('./mcp_panel')], bundle: true, write: false, minify: true
      });
      const html = require('node:fs').readFileSync(__dirname + '/mcp_panel.html', 'utf8');
      panelHtml = html.replace('<!--panel-->', () => '<script>' + outputFiles[0].text + '</script>');
    }
    return { contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: panelHtml }] };
  });
};
