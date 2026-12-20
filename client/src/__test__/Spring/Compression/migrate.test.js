jest.mock('../../../components/Message', () => ({
  displayMessage: jest.fn()
}));

import { initialState } from '../../../designtypes/Spring/Compression/initialState';
import { initialState as metricInitialState } from '../../../designtypes/Spring/Compression/initialState_metric_units';
import { migrate } from '../../../designtypes/Spring/Compression/migrate';
import * as o from '../../../designtypes/Spring/Compression/symbol_table_offsets';
import { initialSystemControls } from '../../../initialSystemControls';
import { DISCRETE } from '../../../store/actionTypes';

const newSymbolNames = new Set([
  'End_Type_Method',
  'End_Closure',
  'Closed_End_Geometry',
  'Transition_Coils',
  'Taper_Amount',
  'Pigtail_Amount',
  'Grind_Amount'
]);

function version13Design(endType) {
  var symbolTable = initialState.symbol_table
    .filter((element) => !newSymbolNames.has(element.name))
    .map((element) => Object.assign({},element));

  symbolTable.splice(46,0,{
    name: 'AddCoils@Solid',
    value: 12345
  });
  symbolTable[43].value = 430043;
  symbolTable[44].value = endType;
  symbolTable[45].value = 450045;
  symbolTable[47].value = 'catalog-after-obsolete-entry';
  symbolTable[53].value = 530053;

  const systemControls = { ...initialSystemControls };
  return Object.assign({},initialState,{
    version: '13',
    symbol_table: symbolTable,
    system_controls: systemControls
  });
}

function designWithEndType(version, endClosure, closedEndGeometry, transitionCoils) {
  var design = JSON.parse(JSON.stringify(initialState));
  design.version = version;
  design.symbol_table[o.End_Closure].value = endClosure;
  design.symbol_table[o.Closed_End_Geometry].value = closedEndGeometry;
  design.symbol_table[o.Transition_Coils].value = transitionCoils;
  return design;
}

describe.each([
  ['Open', 1, 1, 1, 0, 0.0, 0.0, 0.0, 0.0],
  ['Open&Ground', 2, 2, 1, 0, 0.0, 0.0, 0.0, 1.0],
  ['Closed', 3, 3, 2, 1, 2.0, 0.0, 0.0, 0.0],
  ['Closed&Ground', 4, 4, 2, 1, 2.0, 0.0, 0.0, 1.0],
  ['Tapered_C&G', 5, 8, 2, 3, 2.0, 1.0, 0.0, 0.5],
  ['Pig-tail', 6, 10, 2, 4, 1.0, 0.0, 2.0, 1.0]
])('version 13 %s migration', (name, oldEndType, endType, endClosure, closedEndGeometry, transitionCoils, taperAmount, pigtailAmount, grindAmount) => {
  it('converts the complete end-type model', () => {
    var migrated = migrate(version13Design(oldEndType));

    expect(migrated.version).toBe('14');
    expect(migrated.symbol_table[o.Wire_Dia].lmin & DISCRETE).toBe(0);
    expect(migrated.symbol_table[o.End_Type_Method].value).toBe(1);
    expect(migrated.symbol_table[o.End_Type].value).toBe(endType);
    expect(migrated.symbol_table[o.End_Closure].value).toBe(endClosure);
    expect(migrated.symbol_table[o.Closed_End_Geometry].value).toBe(closedEndGeometry);
    expect(migrated.symbol_table[o.Inactive_Coils].value).toBe(450045);
    expect(migrated.symbol_table[o.Transition_Coils].value).toBe(transitionCoils);
    expect(migrated.symbol_table[o.Taper_Amount].value).toBe(taperAmount);
    expect(migrated.symbol_table[o.Pigtail_Amount].value).toBe(pigtailAmount);
    expect(migrated.symbol_table[o.Grind_Amount].value).toBe(grindAmount);
  });
});

it('removes only AddCoils@Solid and preserves values around every splice boundary', () => {
  var migrated = migrate(version13Design(3));

  expect(migrated.symbol_table).toHaveLength(initialState.symbol_table.length);
  expect(migrated.symbol_table.map((element) => element.name)).toEqual(initialState.symbol_table.map((element) => element.name));
  expect(migrated.symbol_table.some((element) => element.name === 'AddCoils@Solid')).toBe(false);
  expect(migrated.symbol_table[43].value).toBe(430043);
  expect(migrated.symbol_table[o.Inactive_Coils].value).toBe(450045);
  expect(migrated.symbol_table[o.Catalog_Name].value).toBe('catalog-after-obsolete-entry');
  expect(migrated.symbol_table[o.tensile_010].value).toBe(530053);
});

it('converts the old User_Specified choice to current user-specified controls', () => {
  var migrated = migrate(version13Design(7));

  expect(migrated.symbol_table[o.End_Type_Method].value).toBe(2);
  expect(migrated.symbol_table[o.End_Type].value).toBe(4);
  expect(migrated.symbol_table[o.End_Closure].value).toBe(2);
  expect(migrated.symbol_table[o.Closed_End_Geometry].value).toBe(1);
  expect(migrated.symbol_table[o.Taper_Amount].value).toBe(0.0);
  expect(migrated.symbol_table[o.Pigtail_Amount].value).toBe(0.0);
  expect(migrated.symbol_table[o.Grind_Amount].value).toBe(0.0);
});

it.each([
  ['open', 1, 0, 0.0],
  ['closed', 2, 1, 2.0],
  ['pigtail', 2, 4, 1.0]
])('version 14 %s design is unchanged', (name, endClosure, closedEndGeometry, transitionCoils) => {
  var design = designWithEndType('14', endClosure, closedEndGeometry, transitionCoils);
  design.symbol_table[o.Weight].tooltip = 'Preserve version-14 tooltip';
  design.system_controls = { ...initialSystemControls };
  design.symbol_table[o.Wire_Dia].lmin |= DISCRETE;
  var before = JSON.parse(JSON.stringify(design));
  var migrated = migrate(design);

  expect(migrated).toEqual(before);

  expect(migrated.version).toBe('14');
  expect(migrated.symbol_table.map((element) => element.name)).toEqual(initialState.symbol_table.map((element) => element.name));
  expect(migrated.symbol_table[o.Transition_Coils].value).toBe(transitionCoils);
});

it('defaults Auto Standard Size to off when a version 14 design has no saved setting', () => {
  const design = designWithEndType('14', 2, 1, 2.0);
  design.system_controls = { enable_auto_search: 1 };
  const migrated = migrate(design);

  expect(migrated.version).toBe('14');
  expect(migrated.system_controls).toEqual({
    enable_auto_search: 1,
  });
});

it('keeps US and metric initial-state end-type entries aligned', () => {
  var first = o.End_Type_Method;
  var last = o.Catalog_Number + 1;

  expect(o.End_Closure).toBe(o.End_Type + 1);
  expect(o.Closed_End_Geometry).toBe(o.End_Closure + 1);
  expect(metricInitialState.symbol_table.map((element) => element.name)).toEqual(initialState.symbol_table.map((element) => element.name));
  expect(metricInitialState.symbol_table.slice(first,last)).toEqual(initialState.symbol_table.slice(first,last));
});
