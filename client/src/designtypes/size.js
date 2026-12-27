import { legacy_createStore as createStore, applyMiddleware } from 'redux';
import reducers from '../store/reducers';
import dispatcher from '../store/middleware/dispatcher';
import { changeSymbolValue, enableDispatcher, inject, setSymbolFlag } from '../store/actions';
import { DISCRETE, FIXED, MIN, MAX } from '../store/actionTypes';
import { search } from '../store/middleware/search';
import { feasibilityColors, getFeasibilityCategory } from '../components/FeasibilityIndicator';
import config from '../config';

export function getDiscreteSizeSymbols(symbolTable) {
  return symbolTable.filter((symbol) => symbol.type === 'equationset' &&
    symbol.input && (symbol.lmin & DISCRETE));
}

export function getSizeTypes(model, options) {
  const { type, symbol_table } = model;
  if (!type || !symbol_table?.length) return [];
  const { getSizeTypes: getDesignSizeTypes } = require('./' + type + '/size.js');
  // The Alerts row may request unavailable types to show disabled options.
  return getDesignSizeTypes(symbol_table, options).filter((name) =>
    symbol_table.some((symbol) => symbol.name === name && symbol.type === 'equationset' && symbol.input));
}

export function getSizes(model, name) {
  const { type, symbol_table } = model;
  if (!type || !symbol_table?.length) return [];
  const { getSizeTypes: getDesignSizeTypes, getSizeEntries } = require('./' + type + '/size.js');
  if (!getDesignSizeTypes(symbol_table).includes(name)) return [];

  return getSizeEntries(name, symbol_table, { includeNonStandard: false })
    .map(([size]) => size)
    .filter(Number.isFinite);
}

export function isAutoStandardPlotEnabled() {
  return config.node.env === 'development' || config.node.env === 'test';
}

export function getSizeColors(state, name, entries) {
  // Search each fixed candidate from the same opening snapshot in a trial store.
  const trialStore = createStore(reducers, state, applyMiddleware(dispatcher));
  const colors = new Map();
  const { objmin } = state.model.system_controls;
  for (const [size] of entries) {
    trialStore.dispatch(inject(state));
    trialStore.dispatch(enableDispatcher());
    trialStore.dispatch(setSymbolFlag(name, MIN, FIXED));
    trialStore.dispatch(setSymbolFlag(name, MAX, FIXED));
    trialStore.dispatch(changeSymbolValue(name, size));
    const objective = search(trialStore, objmin, undefined, { includeNeighborhood: false });
    colors.set(size, feasibilityColors[getFeasibilityCategory(objective, objmin)]);
  }
  return colors;
}
