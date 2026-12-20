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

function independentInputs(model) {
  return model.symbol_table.filter((symbol) => symbol.type === 'equationset' && symbol.input);
}

function refineTrial(store, objmin, merit) {
  const model = store.getState().model;
  const inputs = independentInputs(model);
  const freeValues = inputs.filter((symbol) => !(symbol.lmin & FIXED)).map((symbol) => symbol.value);
  if (freeValues.length === 0) return;

  const { del, delmin, maxit, tol } = model.system_controls;
  store.dispatch(enableDispatcher(false));
  const termination = patsh(store, freeValues, del, delmin, objmin, maxit, tol, merit);
  let freeIndex = 0;
  const values = inputs.map((symbol) => symbol.lmin & FIXED ? symbol.value : freeValues[freeIndex++]);
  store.dispatch(enableDispatcher());
  // Evaluate feasibility separately from any Seek merit used to guide the trial.
  store.dispatch(changeInputSymbolValues(values));
  return termination;
}

function adoptedSizesMessage(combination) {
  return combination.map(([name, size]) => name + ' set to Standard Size ' + size).join('. ');
}

export function postSearch(store, values, objmin, termination, seekGoal) {
  store.dispatch(enableDispatcher());
  store.dispatch(changeInputSymbolValues(values));
  const baseline = store.getState();
  const model = baseline.model;
  const feasibilityLimit = model.system_controls.objmin;
  if (!seekGoal && !(model.result.objective_value <= feasibilityLimit)) return { values, termination };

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
  const rank = seekGoal?.rank ?? ((model) => model.result.objective_value);
  const feasible = (model) => model.result.objective_value <= feasibilityLimit;
  let best;
  for (const combination of combinations) {
    store.dispatch(inject(baselineClone));
    store.dispatch(enableDispatcher());
    for (const [name, size] of combination) {
      store.dispatch(changeSymbolValue(name, size));
      store.dispatch(setSymbolFlag(name, MIN, FIXED));
      store.dispatch(setSymbolFlag(name, MAX, FIXED));
    }
    let trial = store.getState().model;
    let trialTermination = termination;
    if (!feasible(trial)) {
      trialTermination = refineTrial(store, seekGoal ? feasibilityLimit : objmin) ?? termination;
      trial = store.getState().model;
    }
    if (!feasible(trial)) continue;

    if (seekGoal) {
      refineTrial(store, objmin, seekGoal.merit);
      const refined = store.getState().model;
      if (feasible(refined) && rank(refined) < rank(trial)) trial = refined;
    }

    const score = rank(trial);
    if (!best || score < best.score) {
      best = {
        score,
        values: independentInputs(trial).map((symbol) => symbol.value),
        termination: trialTermination,
        sizeMessage: adoptedSizesMessage(combination)
      };
    }
  }

  const startingModel = seekGoal?.startingModel;
  if (startingModel && feasible(startingModel) && (!best || rank(startingModel) < best.score)) {
    const startingSizes = targets.map(({ symbol }) => {
      const value = startingModel.symbol_table.find((entry) => entry.name === symbol.name).value;
      return [symbol.name, value];
    });
    if (startingSizes.every(([name, size]) => getStandardSizes(startingModel, name).includes(size))) {
      return {
        values: independentInputs(startingModel).map((symbol) => symbol.value),
        termination,
        sizeMessage: 'Retained the starting standard sizes. ' + adoptedSizesMessage(startingSizes)
      };
    }
  }
  return best ?? { values, termination, sizeMessage: fallbackMessage(targets) };
}
