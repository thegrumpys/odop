const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const store = require('./client_runtime');
const { inject } = require('../client/src/store/actions');
const { invokeInit } = require('../client/src/store/middleware/invokeInit');
const { invokeEquationSet } = require('../client/src/store/middleware/invokeEquationSet');
const defaults = store.getState();

function groupOf(symbol) {
  if (symbol.type === 'calcinput') return 'calculationInputs';
  return symbol.input ? 'independentVariables' : 'dependentVariables';
}

function calculate({ type, units, independentVariables, calculationInputs }, evaluate) {
  const file = units === 'metric' ? 'initialState_metric_units' : 'initialState';
  const model = structuredClone(require('../client/src/designtypes/' + type + '/' + file).initialState);
  for (const [group, values] of Object.entries({ independentVariables, calculationInputs })) {
    for (const [name, value] of Object.entries(values)) {
      const symbol = model.symbol_table.find(entry => entry.name === name);
      if (!symbol?.input || groupOf(symbol) !== group || typeof symbol.value !== 'number') {
        throw new Error('Invalid numeric override in ' + group + ': ' + name);
      }
      symbol.value = value;
    }
  }
  store.dispatch(inject({ ...defaults, model }));
  invokeInit(store);
  if (evaluate) invokeEquationSet(store);
  const groups = { independentVariables: {}, dependentVariables: {}, calculationInputs: {} };
  for (const symbol of store.getState().model.symbol_table) {
    const { name, value, units, input } = symbol;
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error('Non-finite result for ' + name);
    }
    groups[groupOf(symbol)][name] = { value, units, input };
  }
  const result = { type, units, evaluated: evaluate, ...groups };
  return { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] };
}

const inputSchema = z.strictObject({
  type: z.enum(['Solid', 'Piston-Cylinder', 'Spring/Compression', 'Spring/Extension', 'Spring/Torsion']),
  units: z.enum(['us', 'metric']).default('us'),
  independentVariables: z.record(z.string(), z.number()).default({}).describe('Equation inputs by exact symbol name'),
  calculationInputs: z.record(z.string(), z.number()).default({}).describe('Numeric global inputs by exact symbol name')
});
module.exports = function createMcpServer() {
  const server = new McpServer({ name: 'odop', version: '1.0.0' });
  server.registerTool('odop_init', {
    description: 'Initialize a fresh ODOP design and inspect symbols and units. Equation outputs are unevaluated.',
    inputSchema
  }, args => calculate(args, false));
  server.registerTool('odop_eqnset', {
    description: 'Initialize a fresh design and evaluate ODOP equations. Repeat all overrides on each call.',
    inputSchema
  }, args => calculate(args, true));
  require('./mcp_design')(server, defaults, inputSchema.shape.type);
  return server;
};
