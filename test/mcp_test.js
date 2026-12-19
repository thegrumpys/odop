const assert = require('node:assert/strict');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');

describe('ODOP MCP over stdio', function () {
  this.timeout(20000);
  const client = new Client({ name: 'test', version: '1' });
  before(() => client.connect(new StdioClientTransport({
    command: process.execPath, args: [require.resolve('../scripts/mcp')]
  })));
  after(() => client.close());

  it('initializes and evaluates every design in both unit systems', async () => {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name).sort(), ['odop_design', 'odop_eqnset', 'odop_init', 'odop_trade']);
    for (const type of ['Solid', 'Piston-Cylinder', 'Spring/Compression', 'Spring/Extension', 'Spring/Torsion']) {
      for (const units of ['us', 'metric']) {
        for (const { name } of tools.filter(t => ['odop_eqnset', 'odop_init'].includes(t.name))) {
          const response = await client.callTool({ name, arguments: { type, units } });
          assert.ok(!response.isError, type + ' ' + response.content[0].text);
          assert.equal(response.structuredContent.evaluated, name === 'odop_eqnset');
        }
      }
    }
  });

  it('uses named inputs, isolates calls and rejects output overrides', async () => {
    const run = (independentVariables, calculationInputs = {}) => client.callTool({ name: 'odop_eqnset', arguments: { type: 'Solid', independentVariables, calculationInputs } });
    const result = await run({ Length: 3, Width: 2, Height: 4 }, { Density: 2 });
    assert.equal(result.structuredContent.calculationInputs.Density.value, 2);
    assert.equal(result.structuredContent.dependentVariables.Weight.value, 48);
    assert.ok((await run({ Density: 2 })).isError);
    assert.equal(result.structuredContent.dependentVariables.Volume.value, 24);
    assert.equal((await run({})).structuredContent.independentVariables.Length.value, 12);
    assert.ok((await run({ Volume: 1 })).isError);
  });

  async function run(args, name = 'odop_design') {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, result.content[0].text);
    return result.structuredContent;
  }

  it('publishes a bundled design panel', async () => {
    const tool = (await client.listTools()).tools.find(t => t.name === 'odop_design');
    const { contents } = await client.readResource({ uri: tool._meta.ui.resourceUri });
    assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.match(contents[0].text, /<script>/);
  });

  for (const type of ['Spring/Compression', 'Spring/Extension', 'Spring/Torsion']) {
    it('edits, searches and seeks ' + type, async () => {
      const base = await run({ type, units: 'metric' });
      assert.equal(base.units, 'metric');
      const name = 'Wire_Dia';
      const value = base.variables[name].value;
      const fixed = await run({ designId: base.designId, operations: [
        { op: 'constraint', name, min: value / 2 },
        { op: 'fix', name, value }, { op: 'search' }
      ] });
      assert.equal(fixed.variables[name].fixed, true);
      assert.equal(fixed.variables[name].value, value);
      const free = await run({ designId: fixed.designId, operations: [{ op: 'free', name }] });
      assert.equal(free.variables[name].min, value / 2);
      assert.equal(free.variables[name].fixed, false);
      for (const direction of ['min', 'max']) {
        const result = await run({ designId: free.designId, operations: [
          { op: 'constraint', name, max: value * 1.1 }, { op: 'seek', name, direction }
        ] });
        assert.ok(result.termination);
      }
    });
  }

  it('compares independent trials and preserves the original after errors', async () => {
    const { designId } = await run({ type: 'Solid' });
    const name = 'Length';
    const { trials } = await run({ designId, alternatives: [8, 10].map(max => [
      { op: 'constraint', name, max }
    ]) }, 'odop_trade');
    assert.deepEqual(trials.map(t => t.variables.Length.max), [8, 10]);
    assert.ok(trials.every(t => t.feasible));
    await assert.rejects(run({ designId, operations: [{ op: 'constraint', name, min: 5, max: 3 }] }), /Minimum exceeds/);
    assert.equal((await run({ designId })).variables.Length.max, null);
    const edited = await run({ designId: trials[0].designId, operations: [
      { op: 'constraint', name, max: null }, { op: 'set', name, value: 7 }, { op: 'fix', name: 'Volume', value: 42 }
    ] });
    assert.equal(edited.variables.Length.max, null);
    assert.equal(edited.variables.Length.value, 7);
    assert.equal(edited.variables.Volume.min, 42);
  });

  it('uses the panel to fix a variable, search and undo through MCP', async () => {
    const { JSDOM } = require('../client/node_modules/jsdom');
    const { contents } = await client.readResource({ uri: 'ui://odop/design.html' });
    const dom = new JSDOM(contents[0].text, { pretendToBeVisual: true, runScripts: 'outside-only' });
    const w = dom.window;
    w.console.debug = () => {};
    w.console.log = () => {};
    const get = selector => w.document.querySelector(selector);
    const send = data => w.dispatchEvent(new w.MessageEvent('message', {
      source: w, data: { jsonrpc: '2.0', ...data }
    }));
    const initial = await client.callTool({ name: 'odop_design', arguments: { type: 'Spring/Compression' } });
    let done;
    w.postMessage = async message => {
      if (message.method === 'ui/initialize') {
        send({ id: message.id, result: { protocolVersion: message.params.protocolVersion,
          hostInfo: { name: 'test', version: '1' }, hostCapabilities: { serverTools: {} }, hostContext: {} } });
      } else if (message.method === 'ui/notifications/initialized') {
        send({ method: 'ui/notifications/tool-result', params: initial });
        done();
      } else if (message.method === 'tools/call') {
        send({ id: message.id, result: await client.callTool(message.params) });
        done();
      }
    };
    async function step(fn) {
      await new Promise(resolve => {
        done = resolve;
        fn();
      });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(get('#error').textContent, '');
      assert.ok(get('#variable').value);
    }
    try {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.TextEncoder = TextEncoder;
      w.TextDecoder = TextDecoder;
      await step(() => w.eval(get('script').textContent));
      get('#variable').value = 'Wire_Dia';
      get('#variable').onchange();
      get('#action').value = 'fix';
      get('#action').onchange();
      await step(() => get('#edit button').click());
      assert.match(get('tbody').textContent, /Wire_Dia · fixed/);
      await step(() => get('#search').click());
      assert.match(get('#termination').textContent, /Search/);
      get('#undo').click();
      get('#undo').click();
      assert.doesNotMatch(get('tbody').textContent, /Wire_Dia · fixed/);
      get('#action').value = 'max';
      get('#action').onchange();
      get('#add').click();
      get('#next').click();
      get('#value').value = '0.2';
      get('#add').click();
      await step(() => get('#compare').click());
      assert.match(get('#trials').textContent, /Use trial 2/);
      get('#trials p:last-child button').click();
      assert.equal(get('#value').value, '0.2');
    } finally {
      w.close();
    }
  });
});
