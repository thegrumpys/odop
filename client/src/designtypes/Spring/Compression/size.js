import { getSizeTable } from '../size';

export function getWireDiaRange(st) {
    const table = getSizeTable('Wire_Dia', st);
    if (!table) return null;

    const sizes = table.slice(1).map((entry) => entry[0]);
    if (sizes.length === 0) return null;
    return { min: Math.min(...sizes), max: Math.max(...sizes) };
}

export { getSizeTypes, getSizeEntries, getSizeTableName } from '../size';
export { getSizeColors } from '../../size';
