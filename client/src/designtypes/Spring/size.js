import * as mo from './mat_offsets';
import { toODOPPrecision } from '../../toODOPPrecision';

const tableColumns = {
  Wire_Dia: mo.wire_dia_filename,
  OD_Free: mo.od_free_filename
};

export function getSizeTypes(st, { includeUnavailable = false } = {}) {
  const propCalcMethod = st.find((symbol) => symbol.name === 'Prop_Calc_Method');
  return includeUnavailable || propCalcMethod?.value === 1 ? Object.keys(tableColumns) : [];
}

function getTableFilename(type, st) {
  const column = tableColumns[type];
  const materialType = st.find((symbol) => symbol.name === 'Material_Type')?.value;
  if (column === undefined || !Number.isInteger(materialType) || materialType <= 0) return undefined;

  const materialFile = st.find((symbol) => symbol.name === 'Material_File')?.value;
  const materials = materialFile === 'mat_metric.json' ? require('./mat_metric.json') : require('./mat_us.json');
  return materials[materialType]?.[column];
}

export function getSizeTableName(type, st) {
  const filename = getTableFilename(type, st);
  return filename ? filename + '.json' : undefined;
}

export function getSizeTable(type, st) {
  const filename = getTableFilename(type, st);
  return filename ? require('./' + filename + '.json') : undefined;
}

export function getSizeEntries(type, st, { includeNonStandard = true } = {}) {
  const table = getSizeTable(type, st);
  const symbol = st.find((entry) => entry.name === type);
  if (!table || !symbol) return [];

  const entries = table.slice(1).map(([size]) => [size, size.toString(), false]);
  const selected = entries.find(([size]) => size === symbol.value);
  if (selected) {
    selected[2] = true;
  } else if (includeNonStandard) {
    entries.push([symbol.value, toODOPPrecision(symbol.value) + ' Non-std', true]);
  }
  return entries.sort((a, b) => a[0] - b[0]);
}
