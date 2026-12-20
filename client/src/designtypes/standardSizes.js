import { DISCRETE } from '../store/actionTypes';

export function getDiscreteSizeSymbols(symbolTable) {
  return symbolTable.filter((symbol) => symbol.type === 'equationset' &&
    symbol.input && (symbol.lmin & DISCRETE));
}

export function getStandardSizes(model, name) {
  const { type, symbol_table } = model;
  if (!type || !symbol_table?.length) return [];
  const { getSizeTypes, getSizeEntries } = require('./' + type + '/size.js');
  if (!getSizeTypes(symbol_table).includes(name)) return [];

  return getSizeEntries(name, symbol_table, { includeNonStandard: false })
    .map(([size]) => size)
    .filter(Number.isFinite);
}
