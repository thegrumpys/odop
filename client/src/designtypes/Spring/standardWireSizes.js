import { FIXED } from '../../store/actionTypes';
import { wire_dia_filename } from './mat_offsets';

export function getStandardWireDiameterCandidates(model) {
  if (!(model.result.objective_value <= model.system_controls.objmin)) return [];

  const symbols = model.symbol_table;
  const wire = symbols.find((symbol) => symbol.name === 'Wire_Dia');
  const propertyMethod = symbols.find((symbol) => symbol.name === 'Prop_Calc_Method');
  if (!wire || (wire.lmin & FIXED) || propertyMethod?.value !== 1) return [];

  const materialIndex = symbols.find((symbol) => symbol.name === 'Material_Type')?.value;
  if (typeof materialIndex !== 'number') return [];

  const materialFile = symbols.find((symbol) => symbol.name === 'Material_File')?.value;
  const materials = materialFile === 'mat_metric.json' ? require('./mat_metric.json') : require('./mat_us.json');
  const filename = materials[materialIndex]?.[wire_dia_filename];
  if (!filename) return [];

  const table = require('./' + filename + '.json');
  let lower;
  let upper;
  for (const [diameter] of table.slice(1)) {
    if (diameter <= wire.value && (lower === undefined || diameter > lower)) lower = diameter;
    if (diameter > wire.value && (upper === undefined || diameter < upper)) upper = diameter;
  }
  return [lower, upper].filter((diameter) => diameter !== undefined);
}
