import { CONSTRAINED, FIXED, MIN, MAX } from '../actionTypes';
import { changeInputSymbolValues, changeSymbolValue, enableDispatcher, inject, setSymbolFlag } from '../actions';
import { getDiscreteSizeSymbols, getStandardSizes } from '../../designtypes/standardSizes';
import { patsh } from './patsh';

function getNearbySizes(model, symbol) {
  const sizes = getStandardSizes(model, symbol.name);
  let lower;
  let upper;
  for (const size of sizes) {
    if (size <= symbol.value && (lower === undefined || size > lower)) lower = size;
    if (size > symbol.value && (upper === undefined || size < upper)) upper = size;
  }
  const nearby = [lower, upper].filter((size) => size !== undefined);
  return nearby.sort(symbol.name === 'Wire_Dia'
    ? (a, b) => b - a
    : (a, b) => Math.abs(a - symbol.value) - Math.abs(b - symbol.value));
}

function fallbackMessage(targets) {
  if (targets.length > 1) {
    return 'No feasible combination of nearby standard wire and outside diameters found.';
  }
  const [{ symbol, sizes }] = targets;
  const { name, value, lmin, lmax, cmin, cmax } = symbol;
  // An exact match at the upper endpoint also has a single candidate.
  const outsideTableBounds = sizes.length === 1 && sizes[0] !== value;
  const constraintsExcludeSizes = sizes.every((size) =>
    ((lmin & CONSTRAINED) && size < cmin) || ((lmax & CONSTRAINED) && size > cmax)
  );
  let message = name + ' set to Non-Standard Size';
  if (outsideTableBounds) {
    message += ' because ' + name + ' is outside the ' +
      (name === 'Wire_Dia' ? 'wire' : 'outside diameter') + ' size table bounds.';
  }
  if (constraintsExcludeSizes) {
    message += outsideTableBounds
      ? ' Constraints on ' + name + ' exclude the nearest standard size.'
      : ' because of constraints on ' + name + '.';
  }
  return message;
}

export function postSearch(store, values, objmin, termination) {
  store.dispatch(enableDispatcher());
  store.dispatch(changeInputSymbolValues(values));
  const baseline = store.getState();
  const model = baseline.model;
  if (!(model.result.objective_value <= model.system_controls.objmin)) return { values, termination };

  const targets = [];
  const discreteSymbols = getDiscreteSizeSymbols(model.symbol_table);
  // Rank wire diameter first when comparing otherwise equally feasible pairs.
  discreteSymbols.sort((a, b) => Number(b.name === 'Wire_Dia') - Number(a.name === 'Wire_Dia'));
  for (const symbol of discreteSymbols) {
    if (symbol.lmin & FIXED) continue;
    const sizes = getNearbySizes(model, symbol);
    if (sizes.length > 0) targets.push({ symbol, sizes });
  }
  if (targets.length === 0) return { values, termination };

  // Try the preferred sizes first so an exact objective tie keeps the preferred combination.
  const combinations = targets.reduce(
    (trials, { symbol, sizes }) => trials.flatMap((trial) => sizes.map((size) => [...trial, [symbol.name, size]])),
    [[]]
  );
  const baselineClone = JSON.parse(JSON.stringify(baseline));
  let best;
  for (const combination of combinations) {
    store.dispatch(inject(baselineClone));
    store.dispatch(enableDispatcher());
    for (const [name, size] of combination) {
      store.dispatch(changeSymbolValue(name, size));
      store.dispatch(setSymbolFlag(name, MIN, FIXED));
      store.dispatch(setSymbolFlag(name, MAX, FIXED));
    }
    const trial = store.getState().model;
    const inputs = trial.symbol_table.filter((symbol) => symbol.type === 'equationset' && symbol.input);
    const controls = trial.system_controls;
    let trialValues = inputs.map((symbol) => symbol.value);
    let objective = trial.result.objective_value;
    let trialTermination = termination;

    if (objective > controls.objmin) {
      const freeValues = inputs.filter((symbol) => !(symbol.lmin & FIXED)).map((symbol) => symbol.value);
      if (freeValues.length === 0) continue;

      store.dispatch(enableDispatcher(false));
      trialTermination = patsh(store, freeValues, controls.del, controls.delmin, objmin, controls.maxit, controls.tol);
      let freeIndex = 0;
      trialValues = inputs.map((symbol) => symbol.lmin & FIXED ? symbol.value : freeValues[freeIndex++]);
      store.dispatch(enableDispatcher());
      store.dispatch(changeInputSymbolValues(trialValues));
      objective = store.getState().model.result.objective_value;
    }

    if (objective <= controls.objmin && (!best || objective < best.objective)) {
      const message = combination.map(([name, size]) => name + ' set to Standard Size ' + size).join('. ');
      best = { objective, values: trialValues, termination: trialTermination + ' ' + message };
    }
  }
  return best ?? { values, termination: termination + ' ' + fallbackMessage(targets) };
}
