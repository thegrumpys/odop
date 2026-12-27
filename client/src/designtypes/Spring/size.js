import * as mo from './mat_offsets';
import { getSizes } from '../size';
import { addAlert } from '../../store/actions';
import { WARN } from '../../components/Alerts';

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

export function getSizeEntries(type, st) {
  const table = getSizeTable(type, st);
  const symbol = st.find((entry) => entry.name === type);
  if (!table || !symbol) return [];

  return table.slice(1).map(([size]) => [size, size.toString(), size === symbol.value]);
}

export function checkStandardWireSize(store) {
  const { model } = store.getState();
  const sizes = getSizes(model, 'Wire_Dia');
  if (sizes.length === 0) return;
  const wire = model.symbol_table.find((symbol) => symbol.name === 'Wire_Dia');
  if (!sizes.includes(wire.value)) {
    store.dispatch(addAlert({
      element: wire,
      name: wire.name,
      message: wire.name + ' is not a standard wire diameter',
      severity: WARN,
      help_url: '[Help](/docs/Help/DesignTypes/Spring/alerts.html#Wire_Dia_Non_Std)'
    }));
  }
}
