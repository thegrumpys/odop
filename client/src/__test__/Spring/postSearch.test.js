import { initialState as compressionUS } from '../../designtypes/Spring/Compression/initialState';
import { initialState as compressionMetric } from '../../designtypes/Spring/Compression/initialState_metric_units';
import { initialState as extensionUS } from '../../designtypes/Spring/Extension/initialState';
import { initialState as extensionMetric } from '../../designtypes/Spring/Extension/initialState_metric_units';
import { initialState as torsionUS } from '../../designtypes/Spring/Torsion/initialState';
import { initialState as torsionMetric } from '../../designtypes/Spring/Torsion/initialState_metric_units';
import { initialSystemControls } from '../../initialSystemControls';
import { CONSTRAINED, DISCRETE, FIXED, MIN } from '../../store/actionTypes';
import { inject, enableDispatcher, loadInitialState, setSymbolFlag, fixSymbolValue, changeSymbolConstraint, changeSymbolValue, seek } from '../../store/actions';
import { invokeInit } from '../../store/middleware/invokeInit';
import { invokeEquationSet } from '../../store/middleware/invokeEquationSet';
import { setSclDen } from '../../store/middleware/setSclDen';
import { updateObjectiveValue } from '../../store/middleware/updateObjectiveValue';
import { search } from '../../store/middleware/search';
import store from '../../store/store';
import config from '../../config';

it.each(['Compression', 'Extension', 'Torsion'])('warns for non-standard wire diameters below the table minimum for %s', (type) => {
  store.dispatch(loadInitialState('Spring/' + type));
  store.dispatch(changeSymbolValue('Material_Type', 2)); // US music wire
  const hasNonStandardAlert = () => store.getState().alertsSlice.alerts.some((alert) => alert.help_url?.includes('#Wire_Dia_Non_Std'));
  store.dispatch(changeSymbolValue('Wire_Dia', 0.007));
  expect(hasNonStandardAlert()).toBe(true);
  store.dispatch(changeSymbolValue('Wire_Dia', 0.008));
  expect(hasNonStandardAlert()).toBe(false);
  store.dispatch(changeSymbolValue('Wire_Dia', 0.107));
  expect(hasNonStandardAlert()).toBe(true);
  store.dispatch(changeSymbolValue('Prop_Calc_Method', 2));
  expect(hasNonStandardAlert()).toBe(false);
});

function loadSpring(initialState, diameter, lmin, lmax, objmin, enableAutoStandardSize = 1, outsideSettings) {
  const model = JSON.parse(JSON.stringify(initialState));
  model.system_controls = { ...initialSystemControls, objmin };
  for (const symbol of model.symbol_table) {
    symbol.lmin = 0;
    symbol.lmax = 0;
  }
  const wireDiameter = model.symbol_table.find((symbol) => symbol.name === 'Wire_Dia');
  Object.assign(wireDiameter, {
    value: diameter,
    cmin: diameter,
    cmax: diameter,
    lmin: enableAutoStandardSize ? lmin | DISCRETE : lmin,
    lmax,
  });
  if (outsideSettings) {
    const outsideDiameter = model.symbol_table.find((symbol) => symbol.name === 'OD_Free');
    Object.assign(outsideDiameter, outsideSettings, { lmin: (outsideSettings.lmin ?? 0) | DISCRETE });
  }

  store.dispatch(inject({ model }));
  store.dispatch(enableDispatcher());
  invokeInit(store);
  invokeEquationSet(store);
  setSclDen(store);
  updateObjectiveValue(store);
}

describe.each([
  ['US compression', compressionUS, 0.107, [0.106, 0.109]],
  ['metric compression', compressionMetric, 2.85, [2.8, 2.9]],
  ['US extension', extensionUS, 0.107, [0.106, 0.109]],
  ['metric extension', extensionMetric, 2.27, [2.25, 2.4]],
  ['US torsion', torsionUS, 0.107, [0.106, 0.109]],
  ['metric torsion', torsionMetric, 2.67, [2.6, 2.7]],
])('PostSearch for %s springs', (_, initialState, baselineDiameter, sizes) => {
  it.each([
    ['the smaller diameter has a lower objective', 0, CONSTRAINED, 1, 0],
    ['the larger diameter has a lower objective', CONSTRAINED, 0, 1, 1],
    ['the two objectives tie exactly', 0, 0, 1, 1],
    ['neither candidate meets the objective threshold', CONSTRAINED, CONSTRAINED, 1e-10, null],
  ])('selects a wire diameter when %s', (_, lmin, lmax, objmin, selected) => {
    loadSpring(initialState, baselineDiameter, lmin, lmax, objmin);
    expect(search(store, objmin)).toBeLessThanOrEqual(objmin);

    const { result, symbol_table } = store.getState().model;
    const wire = symbol_table.find((symbol) => symbol.name === 'Wire_Dia');
    expect(result.termination_condition).toContain(selected === null
      ? 'Wire_Dia set to Non-Standard Size because of constraints on Wire_Dia.'
      : 'Wire_Dia set to Standard Size ' + sizes[selected] + '.');
    expect(wire.value).toBe(selected === null ? baselineDiameter : sizes[selected]);
    expect(wire.lmin & FIXED).toBe(0);
    expect(wire.lmax & FIXED).toBe(0);
    expect(wire.lmin).toBe(lmin | DISCRETE);
    expect(wire.lmax).toBe(lmax);
    expect(wire.cmin).toBe(baselineDiameter);
    expect(wire.cmax).toBe(baselineDiameter);
  });
});

it('explains when no adjacent standard sizes are feasible', () => {
  const objmin = 1e-10;
  loadSpring(compressionUS, 0.107, 0, 0, objmin, 1, { value: 1.15, lmin: FIXED, lmax: FIXED });
  store.dispatch(fixSymbolValue('Mean_Dia'));
  expect(search(store, objmin)).toBeLessThanOrEqual(objmin);
  const { result, symbol_table } = store.getState().model;
  expect(symbol_table.find((symbol) => symbol.name === 'Wire_Dia').value).toBe(0.107);
  expect(result.termination_condition).toMatch(/Wire_Dia set to Non-Standard Size because no adjacent standard sizes were found feasible\.$/);
});

it('retains an existing standard wire diameter across repeated equally feasible Searches', () => {
  const objmin = 1e-10;
  loadSpring(compressionUS, 0.105, 0, 0, objmin);
  for (let i = 0; i < 3; i++) {
    expect(search(store, objmin)).toBe(0);
    const { symbol_table, result } = store.getState().model;
    expect(symbol_table.find((symbol) => symbol.name === 'Wire_Dia').value).toBe(0.105);
    expect(result.auto_standard_evaluation.trials.map((trial) => [trial.sizes.Wire_Dia, trial.objective]))
      .toEqual([[0.105, 0], [0.106, 0]]);
  }
});

it('defers standard-size adoption until the final stage of Seek including feasibility recovery', () => {
  store.dispatch(loadInitialState('Spring/Compression'));
  store.dispatch(setSymbolFlag('Wire_Dia', MIN, DISCRETE));
  store.dispatch(fixSymbolValue('Force_1', 10));
  store.dispatch(fixSymbolValue('Force_2', 39));
  store.dispatch(setSymbolFlag('L_Stroke', MIN, CONSTRAINED));
  store.dispatch(changeSymbolConstraint('L_Stroke', MIN, 1.75));
  const searchSpy = jest.spyOn(require('../../store/middleware/search'), 'search');
  const postSearchSpy = jest.spyOn(require('../../store/middleware/postSearch'), 'postSearch');
  try {
    store.dispatch(seek('Weight', MIN));
    expect(searchSpy).toHaveBeenCalledTimes(3);
    expect(searchSpy.mock.calls[1][2]).toBeUndefined();
    expect(postSearchSpy).toHaveBeenCalledTimes(1);
    expect(postSearchSpy.mock.calls[0][4]).toMatchObject({ rank: expect.any(Function) });
    const { result, system_controls } = store.getState().model;
    expect(result.objective_value).toBeLessThanOrEqual(system_controls.objmin);
    expect(result.auto_standard_evaluation.operation).toBe('Seek');
  } finally {
    searchSpy.mockRestore();
    postSearchSpy.mockRestore();
  }
});

it.each([
  ['both sizes are free', 1, 0, { value: 1.15 }, 0.109, 1.1],
  ['both preferred candidates are excluded', 1, CONSTRAINED, { value: 1.15, lmin: CONSTRAINED, cmin: 1.14 }, 0.106, 1.225],
  ['every pair fails', 1, 0, { value: 1.15, lmin: CONSTRAINED, lmax: CONSTRAINED, cmin: 1.14, cmax: 1.16 }, 0.107, 1.15],
  ['only OD_Free is enabled', 0, 0, { value: 1.15 }, 0.107, 1.1],
  ['OD_Free is fixed', 1, 0, { value: 1.15, lmin: FIXED, lmax: FIXED }, 0.109, 1.15],
])('chooses the expected standard sizes when %s', (_, enableWire, wireMaxFlag, outsideSettings, expectedWire, expectedOutside) => {
  const objmin = 1e-10;
  loadSpring(compressionUS, 0.107, 0, wireMaxFlag, objmin, enableWire, outsideSettings);
  expect(search(store, objmin)).toBeLessThanOrEqual(objmin);

  const { symbol_table, result } = store.getState().model;
  expect(symbol_table.find((symbol) => symbol.name === 'Wire_Dia'))
    .toMatchObject({ value: expectedWire, lmin: enableWire ? DISCRETE : 0, lmax: wireMaxFlag, cmax: 0.107 });
  expect(symbol_table.find((symbol) => symbol.name === 'OD_Free'))
    .toMatchObject({ lmax: 0, ...outsideSettings, lmin: (outsideSettings.lmin ?? 0) | DISCRETE, value: expectedOutside });
  if (expectedWire === 0.107 && expectedOutside === 1.15) {
    expect(result.termination_condition).toContain('No feasible combination of nearby standard wire and outside diameters found.');
    const evaluation = result.auto_standard_evaluation;
    expect(evaluation.baseline.sizes).toEqual({ Wire_Dia: 0.107, OD_Free: 1.15 });
    expect(evaluation.selectedTrial).toBeNull();
    expect(evaluation.trials).toHaveLength(4);
    expect(evaluation.trials.every((trial) => trial.objective > objmin)).toBe(true);
    const { axes, points } = evaluation.neighborhood;
    expect(axes).toEqual([
      { name: 'Wire_Dia', sizes: [0.101, 0.102, 0.105, 0.106, 0.107, 0.109, 0.110, 0.111, 0.112] },
      { name: 'OD_Free', sizes: [0.720, 0.850, 0.975, 1.100, 1.15, 1.225, 1.460, 1.687, 1.937] }
    ]);
    expect(axes.map(({ name, sizes }) => sizes[4])).toEqual(axes.map(({ name }) => evaluation.baseline.sizes[name]));
    expect(points).toHaveLength(81);
    expect(points).toContainEqual(evaluation.baseline);
    for (const trial of evaluation.trials) {
      expect(points).toContainEqual(trial);
    }
  }
  if (expectedWire !== 0.107) {
    expect(result.termination_condition).toContain('Wire_Dia set to Standard Size ' + expectedWire);
  }
  if (expectedOutside !== 1.15) {
    expect(result.termination_condition).toContain('OD_Free set to Standard Size ' + expectedOutside);
  }
});

it.each([
  ['below the table minimum', 0.007, 0.008, 0, CONSTRAINED, 1e-10, false],
  ['above the table maximum', 0.263, 0.262, CONSTRAINED, 0, 1e-10, false],
  ['above the table maximum with a feasible endpoint', 0.263, 0.262, 0, 0, 1e-10, true],
  ['at the table maximum', 0.262, 0.262, 0, 0, 1e-10, true],
])('reports the standard size outcome when Wire_Dia is %s', (_, diameter, endpoint, lmin, lmax, objmin, accepted) => {
  loadSpring(compressionUS, diameter, lmin, lmax, objmin, 0);
  expect(search(store, objmin)).toBeLessThanOrEqual(objmin);
  const baselineWire = store.getState().model.symbol_table.find((symbol) => symbol.name === 'Wire_Dia');

  loadSpring(compressionUS, diameter, lmin, lmax, objmin);
  expect(search(store, objmin)).toBeLessThanOrEqual(objmin);

  const { result, symbol_table } = store.getState().model;
  const { axes, points } = result.auto_standard_evaluation.neighborhood;
  expect(axes[0].sizes[4]).toBe(baselineWire.value);
  expect(points.every((point) => point.sizes.Wire_Dia !== null)).toBe(true);
  expect(points.every((point) => Number.isFinite(point.sizes.OD_Free) && Number.isFinite(point.weight))).toBe(true);
  expect(points).toHaveLength(5);
  expect(axes[0].sizes.filter((size) => size === null)).toHaveLength(4);
  expect(symbol_table.find((symbol) => symbol.name === 'Wire_Dia').value).toBe(accepted ? endpoint : baselineWire.value);
  if (accepted) {
    expect(result.termination_condition).toContain('Wire_Dia set to Standard Size ' + endpoint);
    expect(result.termination_condition).not.toContain('outside the wire size table bounds');
  } else {
    expect(result.termination_condition).toContain(
      'Wire_Dia set to Non-Standard Size because Wire_Dia is outside the wire size table bounds.'
    );
    expect(result.termination_condition).toContain('Constraints on Wire_Dia exclude the nearest standard size.');
  }
});

it('evaluates additional inspection points only in development and test', () => {
  const originalEnvironment = config.node.env;
  const patternSearch = jest.spyOn(require('../../store/middleware/patsh'), 'runPatternSearch');
  const objmin = 1e-10;
  const outside = { value: 1.15, lmin: CONSTRAINED, cmin: 1.14 };
  function runSearch(environment) {
    config.node.env = environment;
    loadSpring(compressionUS, 0.107, 0, CONSTRAINED, objmin, 1, outside);
    patternSearch.mockClear();
    expect(search(store, objmin)).toBeLessThanOrEqual(objmin);
    const { result, symbol_table } = store.getState().model;
    return { result, values: symbol_table.map((symbol) => symbol.value), calls: patternSearch.mock.calls.length };
  }
  try {
    const development = runSearch('development');
    expect(development.result.auto_standard_evaluation.neighborhood.points).toHaveLength(81);
    const test = runSearch('test');
    expect(test.result.auto_standard_evaluation.neighborhood.points).toHaveLength(81);
    expect(test.values).toEqual(development.values);
    expect(test.calls).toBe(development.calls);
    for (const environment of ['production', 'staging']) {
      const result = runSearch(environment);
      expect(result.result.auto_standard_evaluation).toBeUndefined();
      expect(result.result.termination_condition).toBe(development.result.termination_condition);
      expect(result.values).toEqual(development.values);
      expect(result.calls).toBeLessThan(development.calls);
    }
  } finally {
    config.node.env = originalEnvironment;
    patternSearch.mockRestore();
  }
});
