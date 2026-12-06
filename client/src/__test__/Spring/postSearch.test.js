import { initialState as compressionUS } from '../../designtypes/Spring/Compression/initialState';
import { initialState as compressionMetric } from '../../designtypes/Spring/Compression/initialState_metric_units';
import { initialState as extensionUS } from '../../designtypes/Spring/Extension/initialState';
import { initialState as extensionMetric } from '../../designtypes/Spring/Extension/initialState_metric_units';
import { initialState as torsionUS } from '../../designtypes/Spring/Torsion/initialState';
import { initialState as torsionMetric } from '../../designtypes/Spring/Torsion/initialState_metric_units';
import { initialSystemControls } from '../../initialSystemControls';
import { CONSTRAINED, FIXED } from '../../store/actionTypes';
import { inject, enableDispatcher } from '../../store/actions';
import { invokeInit } from '../../store/middleware/invokeInit';
import { invokeEquationSet } from '../../store/middleware/invokeEquationSet';
import { setSclDen } from '../../store/middleware/setSclDen';
import { updateObjectiveValue } from '../../store/middleware/updateObjectiveValue';
import { search } from '../../store/middleware/search';
import store from '../../store/store';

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
    const model = JSON.parse(JSON.stringify(initialState));
    model.system_controls = { ...initialSystemControls, enable_auto_std_size: 1, objmin };
    for (const symbol of model.symbol_table) {
      symbol.lmin = 0;
      symbol.lmax = 0;
    }
    const wireDiameter = model.symbol_table.find((symbol) => symbol.name === 'Wire_Dia');
    Object.assign(wireDiameter, {
      value: baselineDiameter,
      cmin: baselineDiameter,
      cmax: baselineDiameter,
      lmin,
      lmax,
    });

    store.dispatch(inject({ model }));
    store.dispatch(enableDispatcher());
    invokeInit(store);
    invokeEquationSet(store);
    setSclDen(store);
    updateObjectiveValue(store);

    expect(search(store, objmin)).toBeLessThanOrEqual(objmin);

    const wire = store.getState().model.symbol_table.find((symbol) => symbol.name === 'Wire_Dia');
    expect(wire.value).toBe(selected === null ? baselineDiameter : sizes[selected]);
    expect(wire.lmin & FIXED).toBe(0);
    expect(wire.lmax & FIXED).toBe(0);
    expect(wire.lmin).toBe(lmin);
    expect(wire.lmax).toBe(lmax);
    expect(wire.cmin).toBe(baselineDiameter);
    expect(wire.cmax).toBe(baselineDiameter);
  });
});
