import { CONSTRAINED, FIXED, MIN, MAX } from '../actionTypes';
import { changeInputSymbolValues, changeSymbolValue, enableDispatcher, inject, setSymbolFlag } from '../actions';
import { getDiscreteSizeSymbols, getStandardSizes } from '../../designtypes/standardSizes';
import { patsh } from './patsh';

const neighborhoodRadius = 4;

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

function getNeighborhoodSizes(model, symbol) {
  const sizes = [...new Set(getStandardSizes(model, symbol.name))].sort((a, b) => a - b);
  const lower = sizes.filter((size) => size < symbol.value).slice(-neighborhoodRadius);
  const upper = sizes.filter((size) => size > symbol.value).slice(0, neighborhoodRadius);
  return [
    ...Array(neighborhoodRadius - lower.length).fill(null),
    ...lower,
    symbol.value,
    ...upper,
    ...Array(neighborhoodRadius - upper.length).fill(null)
  ];
}

function sizeCombinations(targets) {
  return targets.reduce(
    (trials, { symbol, sizes }) => trials.flatMap((trial) => sizes.map((size) => [...trial, [symbol.name, size]])),
    [[]]
  );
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

function evaluateTrial(store, baselineClone, combination, feasibilityLimit, objmin, termination, seekGoal, rank) {
  store.dispatch(inject(baselineClone));
  store.dispatch(enableDispatcher());
  for (const [name, size] of combination) {
    store.dispatch(changeSymbolValue(name, size));
    store.dispatch(setSymbolFlag(name, MIN, FIXED));
    store.dispatch(setSymbolFlag(name, MAX, FIXED));
  }
  let trial = store.getState().model;
  let trialTermination = termination;
  if (!(trial.result.objective_value <= feasibilityLimit)) {
    trialTermination = refineTrial(store, seekGoal ? feasibilityLimit : objmin) ?? termination;
    trial = store.getState().model;
  }
  if (trial.result.objective_value <= feasibilityLimit && seekGoal) {
    refineTrial(store, objmin, seekGoal.merit);
    const refined = store.getState().model;
    if (refined.result.objective_value <= feasibilityLimit && rank(refined) < rank(trial)) trial = refined;
  }
  return { trial, trialTermination };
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
  const combinations = sizeCombinations(targets);
  const baselineClone = JSON.parse(JSON.stringify(baseline));
  const rank = seekGoal?.rank ?? ((model) => model.result.objective_value);
  const feasible = (model) => model.result.objective_value <= feasibilityLimit;
  const point = (model) => {
    const value = (name) => model.symbol_table.find((symbol) => symbol.name === name).value;
    return {
      objective: model.result.objective_value,
      sizes: { Wire_Dia: value('Wire_Dia'), OD_Free: value('OD_Free') },
      weight: value('Weight')
    };
  };
  const evaluation = {
    objmin: feasibilityLimit,
    dimensions: targets.map(({ symbol }) => ({ name: symbol.name, units: symbol.units })),
    units: Object.fromEntries(['Wire_Dia', 'OD_Free', 'Weight'].map((name) => [
      name, model.symbol_table.find((symbol) => symbol.name === name).units
    ])),
    baseline: point(model),
    trials: [],
    selectedTrial: null
  };
  let best;
  for (const combination of combinations) {
    const { trial, trialTermination } = evaluateTrial(store, baselineClone, combination, feasibilityLimit, objmin, termination, seekGoal, rank);

    const trialIndex = evaluation.trials.length;
    evaluation.trials.push(point(trial));
    if (!feasible(trial)) continue;

    const score = rank(trial);
    if (!best || score < best.score) {
      evaluation.selectedTrial = trialIndex;
      best = {
        score,
        values: independentInputs(trial).map((symbol) => symbol.value),
        termination: trialTermination,
        sizeMessage: adoptedSizesMessage(combination)
      };
    }
  }

  // The additional inspection trials use the same continuous solution as the
  // original trials. They do not participate in the adoption decision.
  if (!seekGoal) {
    const neighborhoodTargets = targets.map(({ symbol }) => ({
      symbol,
      sizes: getNeighborhoodSizes(model, symbol)
    }));
    const knownPoints = [evaluation.baseline, ...evaluation.trials];
    evaluation.neighborhood = {
      axes: neighborhoodTargets.map(({ symbol, sizes }) => ({ name: symbol.name, sizes })),
      points: sizeCombinations(neighborhoodTargets.map(({ symbol, sizes }) => ({
        symbol, sizes: sizes.filter((size) => size !== null)
      }))).map((combination) => {
        const known = knownPoints.find((entry) => combination.every(([name, size]) => entry.sizes[name] === size));
        if (known) return known;
        const { trial } = evaluateTrial(store, baselineClone, combination, feasibilityLimit, objmin, termination, seekGoal, rank);
        return point(trial);
      })
    };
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
  return { ...(best ?? { values, termination, sizeMessage: fallbackMessage(targets) }), evaluation };
}
