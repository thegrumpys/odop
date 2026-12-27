import { legacy_createStore as createStore, applyMiddleware } from 'redux';
import reducers from '../store/reducers';
import dispatcher from '../store/middleware/dispatcher';
import { changeSymbolValue, enableDispatcher, inject, setSymbolFlag } from '../store/actions';
import { DISCRETE, FIXED, MIN, MAX } from '../store/actionTypes';
import { search } from '../store/middleware/search';
import { feasibilityColors, getFeasibilityCategory } from '../components/FeasibilityIndicator';
import config from '../config';
import { toODOPPrecision } from '../toODOPPrecision';

export function getDiscreteSizeSymbols(symbolTable) {
  return symbolTable.filter((symbol) => symbol.type === 'equationset' &&
    symbol.input && (symbol.lmin & DISCRETE));
}

export function getSizeTypes(model, { includeUnavailable = false } = {}) {
  const { type, symbol_table } = model;
  if (!type || !symbol_table?.length) return [];
  const { getSizeTypes: getDesignSizeTypes } = require('./' + type + '/size.js');
  // The Alerts row may request unavailable types to show disabled options.
  return getDesignSizeTypes(symbol_table, { includeUnavailable }).filter((name) =>
    symbol_table.some((symbol) => symbol.name === name && symbol.type === 'equationset' && symbol.input) &&
    (includeUnavailable || getStandardEntries(model, name).length > 0));
}

function getStandardEntries(model, name) {
  const { type, symbol_table } = model;
  if (!type || !symbol_table?.length) return [];
  const { getSizeTypes: getDesignSizeTypes, getSizeEntries } = require('./' + type + '/size.js');
  if (!getDesignSizeTypes(symbol_table).includes(name)) return [];

  return getSizeEntries(name, symbol_table, { includeNonStandard: false })
    .filter(([size]) => Number.isFinite(size));
}

export function getSizes(model, name) {
  return getStandardEntries(model, name).map(([size]) => size).sort((a, b) => a - b);
}

export function getSizeEntries(model, name) {
  const standardEntries = getStandardEntries(model, name);
  if (standardEntries.length === 0) return [];
  const current = model.symbol_table.find((symbol) => symbol.name === name)?.value;
  const entries = standardEntries.map(([size, label]) => [size, label ?? size.toString(), size === current]);
  if (Number.isFinite(current) && !entries.some((entry) => entry[2])) {
    entries.push([current, toODOPPrecision(current) + ' Non-std', true]);
  }
  return entries.sort((a, b) => a[0] - b[0]);
}

export function getSizeTableName(model, name) {
  if (!model.type || !model.symbol_table?.length) return undefined;
  const { getSizeTableName: getDesignSizeTableName } = require('./' + model.type + '/size.js');
  return getDesignSizeTableName?.(name, model.symbol_table);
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

export function getSizeSelection(state, name) {
  const entries = getSizeEntries(state.model, name);
  return {
    entries,
    tableName: getSizeTableName(state.model, name),
    colors: getSizeColors(state, name, entries)
  };
}
