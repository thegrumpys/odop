import * as o from './symbol_table_offsets';

export function getSizeTypes(st, { includeUnavailable = false } = {}) {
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
