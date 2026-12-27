import * as o from './symbol_table_offsets';

import { getSizeTable } from '../size';

export function getWireDiaRange(st) {
    const table = getSizeTable('Wire_Dia', st);
    if (!table) return null;

    const sizes = table.slice(1).map((entry) => entry[0]);
    if (sizes.length === 0) return null;
    return { min: Math.min(...sizes), max: Math.max(...sizes) };
}

export function getSizeTypes(st, { includeUnavailable = false } = {}) {
//    console.log('getSizeTypes','st=',st);
    const prop_calc_method = st[o.Prop_Calc_Method];
//    console.log('getSizeTypes','prop_calc_method=',prop_calc_method);
    if (includeUnavailable || prop_calc_method.value === 1) {
      var result = [
          'Wire_Dia', // Default
          'OD_Free'
      ];
    } else {
      var result = [];
    }
//    console.log('getSizeTypes result=',result);
    return result;
}

export { getSizeEntries, getSizeTableName } from '../size';
export { getSizeColors } from '../../size';
