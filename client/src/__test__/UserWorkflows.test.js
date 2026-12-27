import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { legacy_createStore as createStore, applyMiddleware } from 'redux';
import App from '../components/App';
import { AuthProvider } from '../components/AuthProvider';
import Spinner, { runWithSpinner } from '../components/Spinner';
import Message from '../components/Message';
import store from '../store/store';
import reducers from '../store/reducers';
import dispatcher from '../store/middleware/dispatcher';
import { search as invokeSearch } from '../store/middleware/search';
import { inject, enableDispatcher, setSymbolFlag, changeSymbolValue, fixSymbolValue } from '../store/actions';
import { CONSTRAINED, DISCRETE, FIXED, MIN, MAX } from '../store/actionTypes';
import { initialSystemControls } from '../initialSystemControls';
import { feasibilityColors, getFeasibilityCategory, getFeasibilityStatus } from '../components/FeasibilityIndicator';
import { getSizeColors } from '../designtypes/size';
import axios from '../axiosConfig';
import config from '../config';

jest.mock('../axiosConfig', () => Object.assign(jest.fn(), {
  get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn()
}));
jest.mock('../logUsage', () => ({ logUsage: jest.fn(), logValue: jest.fn() }));
jest.mock('../config', () => ({
  node: { env: 'test' },
  features: { enableDB: true },
  env: {
    types: ['Piston-Cylinder', 'Solid', 'Spring/Compression', 'Spring/Extension', 'Spring/Torsion'],
    type: 'Piston-Cylinder', name: 'Startup', units: 'US', view: 'Advanced'
  },
  url: { type: 'Piston-Cylinder', name: 'Startup', view: 'Advanced', prompt: false },
  session: { refresh: 3600 }
}));

global.IS_REACT_ACT_ENVIRONMENT = true;

const clone = (value) => JSON.parse(JSON.stringify(value));
const emptyStore = clone(store.getState());
const initialUrl = { ...config.url };
const account = {
  isAuthenticated: true, isAdmin: false, token: 'workflow-user',
  email: 'workflow@example.com', first_name: 'Release', last_name: 'Tester'
};
let root;
let div;
let library;
let signedIn;

function design(type = 'Piston-Cylinder', units = 'US') {
  const suffix = units === 'US' ? '' : '_metric_units';
  const model = clone(require('../designtypes/' + type + '/initialState' + suffix).initialState);
  model.system_controls = { ...initialSystemControls, enable_auto_search: 0, enable_auto_fix: 0 };
  return model;
}

// Only HTTP is replaced: components, routing, Redux, calculations and storage are real.
async function request(method, url, data) {
  if (url === '/api/v1/me') return { data: { authState: signedIn ? account : { isAuthenticated: false, isAdmin: false } } };
  if (url === '/api/v1/has-password') return { data: { hasPassword: true } };
  if (url === '/api/v1/login') {
    if (data.email !== account.email || data.password !== 'Release123') {
      const error = new Error('Unknown email or password, or inactive account.');
      error.response = { data: { error: { message: error.message, severity: 'error' } } };
      throw error;
    }
    signedIn = true;
    return { data: {} };
  }
  if (url === '/api/v1/logout') {
    signedIn = false;
    return { data: {} };
  }
  const match = url.match(/^\/api\/v1\/designtypes\/([^/]+)\/designs(?:\/(.+))?$/);
  if (!match) throw new Error('Unexpected test request: ' + method + ' ' + url);
  const type = decodeURIComponent(match[1]);
  const name = match[2] && decodeURIComponent(match[2]);
  const key = type + ':' + name;
  if (method === 'GET' && !name) {
    return { data: [{ user: null, name: 'Startup' }, ...Object.keys(library)
      .filter((entry) => entry.startsWith(type + ':'))
      .map((entry) => ({ user: account.token, name: entry.slice(type.length + 1) }))] };
  }
  if (method === 'GET' && (name === 'Startup' || library[key])) return { data: clone(library[key] || design(type)) };
  if (method === 'POST' || method === 'PUT') {
    library[key] = clone(data);
    return { data: {} };
  }
  throw new Error('Unexpected test request: ' + method + ' ' + url);
}

async function settle() {
  // Drain promises and modal/calculation timers without waiting on wall-clock time.
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
      jest.advanceTimersByTime(400);
    });
  }
}

async function click(element) {
  expect(element).not.toBeNull();
  act(() => element.click());
  await settle();
}

function button(text, scope = document) {
  return Array.from(scope.querySelectorAll('button')).find((entry) => entry.textContent.replace(/\s+/g, ' ').trim() === text) || null;
}

async function menu(name, item) {
  await click(Array.from(div.querySelectorAll('.dropdown-toggle')).find((entry) => entry.textContent === name));
  await click(Array.from(div.querySelectorAll('.dropdown-menu.show .dropdown-item')).find((entry) => entry.textContent === item));
}

async function toggleAutoStandardOutside() {
  const toggle = div.querySelector('#auto_std_size_options button');
  if (toggle.getAttribute('aria-expanded') === 'false') await click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  await click(div.querySelector('#auto_std_size_od_free').labels[0]);
  await click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
}

async function input(selector, value) {
  const element = document.querySelector(selector);
  expect(element).not.toBeNull();
  act(() => {
    element.focus();
    const prototype = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value);
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
  await settle();
}

async function newDesign(type, units = 'US') {
  await menu('File', 'New…');
  await input('#fileOpenSelectType', type);
  await input('#fileOpenSelectName', units === 'US' ? 'Startup' : 'Startup_Metric');
  await click(button('Open', document.querySelector('.modal.show')));
}

function symbol(name) {
  return store.getState().model.symbol_table.find((entry) => entry.name === name);
}

beforeEach(async () => {
  // Let React's act() await check run on the native microtask queue.
  jest.useFakeTimers({ doNotFake: ['queueMicrotask'] });
  jest.clearAllMocks();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  config.url = { ...initialUrl };
  library = {};
  signedIn = true;
  axios.get.mockImplementation((url) => request('GET', url));
  axios.post.mockImplementation((url, data) => request('POST', url, data));
  axios.mockImplementation(({ method, url, data }) => request(method, url, data));
  store.dispatch(inject(clone(emptyStore)));
  store.dispatch(enableDispatcher(true));
  div = document.createElement('div');
  document.body.appendChild(div);
  root = createRoot(div);
});

async function renderApp() {
  await act(async () => root.render(<Provider store={store}><AuthProvider><App /><Spinner /><Message /></AuthProvider></Provider>));
  await settle();
}

afterEach(async () => {
  act(() => root.unmount());
  await settle();
  div.remove();
  localStorage.clear();
  jest.useRealTimers();
});

test.each(['Piston-Cylinder', 'Solid', 'Spring/Compression', 'Spring/Extension', 'Spring/Torsion'])(
  'creates a %s design through File New and renders each supported view', async (type) => {
    await renderApp();
    await newDesign(type);
    expect(div.querySelector('img[alt="' + type + ' icon"]')).not.toBeNull();
    const views = require('../designtypes/' + type + '/view').getViewNames();
    for (const view of views) {
      await menu('View', view.title);
      expect(store.getState().view).toBe(view.name);
      expect(div.querySelector(view.name === 'Advanced' ? '#nvut' : '.report-table')).not.toBeNull();
    }
    expect(store.getState().spinnerSlice.show).toBe(false);
    expect(store.getState().messageSlice.show).toBe(false);
  }
);

test.each(['Spring/Compression', 'Spring/Extension', 'Spring/Torsion'])(
  'creates a metric %s design with metric wire units', async (type) => {
    await renderApp();
    await newDesign(type, 'Metric');
    expect(store.getState().model.units).toBe('Metric');
    expect(document.getElementById('nvuriv_units_Wire_Dia').textContent).toBe('mm');
  }
);

test.each(['Piston-Cylinder', 'Solid'])('File Preferences hides Auto Standard for %s', async (type) => {
  await renderApp();
  await newDesign(type);
  expect(div.querySelector('#auto_std_size_options')).toBeNull();
  await menu('File', 'Preferences…');

  const preferences = document.querySelector('.modal.show');
  expect(preferences.querySelector('#enable_auto_search')).not.toBeNull();
  expect(preferences.textContent).not.toContain('enable_auto_std_wire_dia');
  expect(preferences.textContent).not.toContain('enable_auto_std_od_free');
  await click(button('Restore Defaults', preferences));
  expect(preferences.textContent).not.toContain('enable_auto_std_wire_dia');
});

test('Auto Standard discovers size tables declared by a non-spring design type', async () => {
  const sizeModule = require('../designtypes/Piston-Cylinder/size');
  const tables = { THICKNESS: [0.04, 0.05], RADIUS: [0.45, 0.5] };
  const types = jest.spyOn(sizeModule, 'getSizeTypes').mockReturnValue(Object.keys(tables));
  const entries = jest.spyOn(sizeModule, 'getSizeEntries').mockImplementation((name, symbols) => {
    const current = symbols.find((entry) => entry.name === name).value;
    return tables[name].map((value) => [value, String(value), value === current]);
  });
  try {
    await renderApp();
    const toggle = div.querySelector('#auto_std_size_options button');
    expect(toggle.textContent).toBe('THICKNESS');
    expect(Array.from(div.querySelectorAll('#auto_std_size_options_menu label'), (label) => label.textContent))
      .toEqual(['THICKNESS', 'RADIUS']);
    await click(div.querySelector('#auto_std_size_thickness'));
    expect(symbol('THICKNESS').lmin & DISCRETE).toBe(DISCRETE);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await click(toggle);
    await click(div.querySelector('#auto_std_size_radius'));
    await click(toggle);
    expect(symbol('RADIUS').lmin & DISCRETE).toBe(DISCRETE);

    await input('#cmxrdv_cmax_STRESS', '10000');
    await click(document.getElementById('searchButton'));
    const { auto_standard_evaluation: evaluation, objective_value } = store.getState().model.result;
    expect(objective_value).toBeLessThanOrEqual(initialSystemControls.objmin);
    expect(evaluation.dimensions.map(({ name }) => name)).toEqual(['THICKNESS', 'RADIUS']);
    expect(Object.keys(evaluation.baseline.sizes)).toEqual(['THICKNESS', 'RADIUS']);
    expect(evaluation.baseline.weight).toBeUndefined();
    expect(tables.THICKNESS).toContain(symbol('THICKNESS').value);
    expect(tables.RADIUS).toContain(symbol('RADIUS').value);
    await click(button('Auto Standard Plot'));
    expect(document.querySelector('.modal.show').textContent).toContain('THICKNESS');
    expect(document.querySelector('.modal.show').textContent).toContain('RADIUS');
    await click(button('Close', document.querySelector('.modal.show')));
    await menu('Action', 'Seek (optimize)…');
    await input('.modal.show select', 'PRESSURE');
    await click(button('Min', document.querySelector('.modal.show')));
    await click(button('Seek', document.querySelector('.modal.show')));
    expect(store.getState().model.result.auto_standard_evaluation.operation).toBe('Seek');
    expect(tables.THICKNESS).toContain(symbol('THICKNESS').value);
    expect(tables.RADIUS).toContain(symbol('RADIUS').value);
  } finally {
    entries.mockRestore();
    types.mockRestore();
  }
});

test('Select Size includes and selects the current non-standard value for a future design type', async () => {
  const sizeModule = require('../designtypes/Piston-Cylinder/size');
  const types = jest.spyOn(sizeModule, 'getSizeTypes').mockReturnValue(['RADIUS']);
  const entries = jest.spyOn(sizeModule, 'getSizeEntries').mockReturnValue([[0.45, '0.45'], [0.5, '0.5']]);
  const tableName = jest.spyOn(sizeModule, 'getSizeTableName').mockReturnValue('radius_us.json');
  try {
    await renderApp();
    expect(symbol('RADIUS').value).toBe(0.4);
    await menu('Action', 'Select Size…');
    const select = document.querySelector('#sizeEntrySelect');
    expect([...select.options].map((option) => Number(option.value))).toEqual([0.4, 0.45, 0.5]);
    expect(select.value).toBe('0.4');
    expect(select.selectedOptions[0].text).toBe('0.4000 Non-std');
    expect(document.querySelector('#sizeTableName').textContent).toBe('radius_us.json');
    expectSelectedSizeColor('#sizeEntrySelect');
    await click(button('Select', document.querySelector('.modal.show')));
    expect(symbol('RADIUS').value).toBe(0.4);
    await menu('Action', 'Select Size…');
    await input('#sizeEntrySelect', '0.45');
    await click(button('Select', document.querySelector('.modal.show')));
    expect(symbol('RADIUS').value).toBe(0.45);
  } finally {
    tableName.mockRestore();
    entries.mockRestore();
    types.mockRestore();
  }
});

test('Auto Standard is available with a standard material', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  const wire = () => div.querySelector('#auto_std_size_wire_dia');
  const outside = () => div.querySelector('#auto_std_size_od_free');

  await input('#nvurci_value_Prop_Calc_Method', '2');
  expect(wire().disabled).toBe(true);
  expect(outside().disabled).toBe(true);

  await input('#nvurci_value_Prop_Calc_Method', '1');
  expect(wire().disabled).toBe(false);
  expect(outside().disabled).toBe(false);
});

test.each([false, true])('Size selections exclude header-only tables (all tables empty: %s)', async (allEmpty) => {
  const wireTable = require('../designtypes/Spring/wire_dia_us_mw.json');
  const standardSizes = wireTable.splice(1);
  const outsideTable = require('../designtypes/Spring/od_free_us.json');
  const outsideSizes = allEmpty ? outsideTable.splice(1) : [];
  try {
    await renderApp();
    await newDesign('Spring/Compression');
    expect(div.querySelector('#auto_std_size_wire_dia').disabled).toBe(true);
    expect(div.querySelector('#auto_std_size_od_free').disabled).toBe(allEmpty);
    await click(Array.from(div.querySelectorAll('.dropdown-toggle')).find((entry) => entry.textContent === 'Action'));
    const selectSize = Array.from(div.querySelectorAll('.dropdown-menu.show .dropdown-item')).find((entry) => entry.textContent === 'Select Size…');
    expect(selectSize.classList.contains('disabled')).toBe(allEmpty);
    if (!allEmpty) {
      await click(selectSize);
      expect([...document.querySelector('#sizeTypeSelect').options].map((option) => option.value)).toEqual(['OD_Free']);
      await click(button('Cancel', document.querySelector('.modal.show')));
    } else {
      await click(selectSize);
      expect(document.querySelector('#sizeEntrySelect')).toBeNull();
      await click(Array.from(div.querySelectorAll('.dropdown-toggle')).find((entry) => entry.textContent === 'Action'));
    }
    await menu('View', 'Calculator');
    await click(document.querySelector('#sn_Wire_Dia + td input'));
    expect(document.querySelector('#select_std_size').disabled).toBe(true);
    expect(document.querySelector('#enter_non_std_size').checked).toBe(true);
  } finally {
    wireTable.push(...standardSizes);
    outsideTable.push(...outsideSizes);
  }
});

test.each([
  [0, 'black', 'STRICTLY FEASIBLE', true],
  [1, 'green', 'FEASIBLE', true],
  [8, 'orange', 'CLOSE TO FEASIBLE', false],
  [8.1, 'red', 'NOT FEASIBLE', false],
  [Infinity, 'purple', 'FEASIBILITY UNDEFINED', false],
  [NaN, 'purple', 'FEASIBILITY UNDEFINED', false]
])('shares the feasibility status and category for objective %s', (objective, category, status, feasible) => {
  expect(getFeasibilityCategory(objective, 1)).toBe(category);
  expect(getFeasibilityStatus(objective, 1)).toMatchObject({ status, feasible });
});

test('the shared spinner clears after an operation fails', async () => {
  const operation = runWithSpinner(() => { throw new Error('Operation failed'); });
  expect(store.getState().spinnerSlice.show).toBe(true);
  const rejection = expect(operation).rejects.toThrow('Operation failed');
  await settle();
  await rejection;
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test('the shared spinner remains visible while another operation is still running', async () => {
  let finishFirst;
  let finishSecond;
  const first = runWithSpinner(() => new Promise((resolve) => { finishFirst = resolve; }), { yieldToBrowser: false });
  const second = runWithSpinner(() => new Promise((resolve) => { finishSecond = resolve; }), { yieldToBrowser: false });
  expect(store.getState().spinnerSlice.show).toBe(true);
  finishFirst();
  await first;
  expect(store.getState().spinnerSlice.show).toBe(true);
  finishSecond();
  await second;
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test('Auto Standard flags survive view changes and autosave', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  const wire = () => div.querySelector('#auto_std_size_wire_dia');
  const menuWire = () => div.querySelector('#auto_std_size_wire_dia_menu');
  const sizeOptions = () => div.querySelector('#auto_std_size_options_menu');
  expect(Array.from(sizeOptions().querySelectorAll('label'), (label) => label.textContent)).toEqual(['Wire_Dia', 'OD_Free']);
  const outside = () => div.querySelector('#auto_std_size_od_free');
  expect(wire().checked).toBe(false);
  expect(menuWire().checked).toBe(false);
  expect(wire().closest('.dropdown-menu')).toBeNull();
  expect(outside().checked).toBe(false);
  expect(outside().closest('.dropdown-menu').classList.contains('show')).toBe(false);

  await click(div.querySelector('#cmnriv_checkbox_Wire_Dia'));
  await click(wire());
  expect(sizeOptions().classList.contains('show')).toBe(false);
  expect(symbol('Wire_Dia').lmin).toBe(CONSTRAINED | DISCRETE);
  expect(menuWire().checked).toBe(true);
  expect(outside().checked).toBe(false);

  await menu('View', 'Calculator');
  expect(wire().checked).toBe(true);
  expect(menuWire().checked).toBe(true);
  const toggle = div.querySelector('#auto_std_size_options button');
  await click(toggle);
  await click(menuWire().labels[0]);
  expect(wire().checked).toBe(false);
  await click(menuWire().labels[0]);
  expect(wire().checked).toBe(true);
  await click(toggle);
  await toggleAutoStandardOutside();
  const { model } = JSON.parse(localStorage.getItem('autosave'));
  expect(model.symbol_table.find((entry) => entry.name === 'Wire_Dia').lmin).toBe(CONSTRAINED | DISCRETE);
  expect(model.symbol_table.find((entry) => entry.name === 'OD_Free').lmin & DISCRETE).toBe(DISCRETE);

  await menu('File', 'Preferences…');
  expect(document.querySelector('.modal.show').textContent).not.toMatch(/enable_auto_std_/);
  await click(button('Cancel', document.querySelector('.modal.show')));
  await click(wire());
  expect(symbol('Wire_Dia').lmin).toBe(CONSTRAINED);
  expect(menuWire().checked).toBe(false);
  expect(outside().checked).toBe(true);
});

test('Redux limits DISCRETE to independent-variable lmin', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  act(() => {
    store.dispatch(setSymbolFlag('ID_Free', MIN, DISCRETE));
    store.dispatch(setSymbolFlag('Wire_Dia', MAX, DISCRETE));
  });
  expect(symbol('ID_Free').lmin & DISCRETE).toBe(0);
  expect(symbol('Wire_Dia').lmax & DISCRETE).toBe(0);
});

test.each(['Advanced', 'Calculator'])('Alerts row labels are styled and show help on keyboard focus in %s', async (view) => {
  await renderApp();
  await newDesign('Spring/Compression');
  await menu('View', view);

  const alertsRow = div.querySelector('.card-header:has(#auto_std_size_wire_dia)');
  expect(alertsRow.querySelector('.fa-info-circle')).toBeNull();
  for (const text of ['', 'Err', 'Warn', 'Notice', 'Info']) {
    const alertButton = button(text, alertsRow);
    expect(alertButton.style.getPropertyValue('--bs-btn-bg')).toBe('#fff');
    expect(alertButton.style.getPropertyValue('--bs-btn-disabled-bg')).toBe('#fff');
  }
  expect(alertsRow.querySelector('#auto_std_size_options').style.backgroundColor).toBe('rgb(232, 232, 232)');
  for (const checkboxId of ['auto_std_size_wire_dia_menu', 'auto_std_size_od_free']) {
    const label = alertsRow.querySelector('#' + checkboxId).labels[0];
    expect(label.style.backgroundColor).toBe('rgb(232, 232, 232)');
  }

  for (const [name, tooltipId, content] of [
    ['Alerts', 'alerts-help', 'messages produced in response to design changes'],
    ['Auto Fix', 'auto-fix-help', 'enable_auto_fix'],
    ['Auto Search', 'auto-search-help', 'enable_auto_search'],
    ['Auto Standard', 'auto-standard-size-help', 'nearby standard sizes']
  ]) {
    const label = Array.from(alertsRow.querySelectorAll('[tabindex="0"]'))
      .find((element) => element.textContent === name);
    expect(label).toBeDefined();
    expect(label.classList.contains('fw-bold')).toBe(true);
    expect(label.style.backgroundColor).toBe('rgb(232, 232, 232)');
    act(() => label.focus());
    await settle();
    expect(document.getElementById(tooltipId)?.textContent).toContain(content);
  }
});

test('the Message row explains why Auto Standard skips a fixed wire diameter', async () => {
  await renderApp();
  await newDesign('Spring/Compression');

  const message = () => div.querySelector('#Message').nextElementSibling.textContent;
  const explanation = 'Auto Standard skipped for Wire_Dia because it is fixed.';
  await click(div.querySelector('#auto_std_size_wire_dia'));
  expect(message()).not.toContain(explanation);
  await click(div.querySelector('#nvuriv_checkbox_Wire_Dia'));
  expect(symbol('Wire_Dia').lmin).toBe(FIXED | DISCRETE);
  expect(message()).toContain(explanation);

  await menu('View', 'Calculator');
  expect(message()).toContain(explanation);
  await menu('View', 'Advanced');
  await click(div.querySelector('#auto_std_size_wire_dia'));
  expect(symbol('Wire_Dia').lmin).toBe(FIXED);
  await click(div.querySelector('#nvuriv_checkbox_Wire_Dia'));
  expect(symbol('Wire_Dia').lmin & DISCRETE).toBe(0);
  expect(message()).not.toContain(explanation);
});

test('editing recalculates dependent values; Fix/Free and MAX constraints affect controls', async () => {
  await renderApp();
  await input('#nvuriv_value_PRESSURE', '600');
  expect(Number(document.getElementById('nvurdv_value_FORCE').value)).toBe(301.6);
  await click(document.getElementById('nvuriv_checkbox_PRESSURE'));
  expect(document.getElementById('cmxriv_cmax_PRESSURE').disabled).toBe(true);
  await click(document.getElementById('nvuriv_checkbox_PRESSURE'));
  expect(document.getElementById('cmxriv_cmax_PRESSURE').disabled).toBe(false);
  await click(document.getElementById('cmxriv_checkbox_PRESSURE'));
  expect(document.getElementById('cmxriv_cmax_PRESSURE').disabled).toBe(true);
  await click(document.getElementById('cmxriv_checkbox_PRESSURE'));
  await input('#cmxriv_cmax_PRESSURE', '550');
  expect(symbol('PRESSURE').vmax).toBeGreaterThan(0);
  expect(store.getState().model.result.objective_value).toBeGreaterThan(0);
});

test.each(['button', 'menu'])('Search through the %s reaches feasibility and clears the spinner', async (source) => {
  await renderApp();
  await input('#cmxrdv_cmax_STRESS', '10000');
  expect(store.getState().model.result.objective_value).toBeGreaterThan(initialSystemControls.objmin);
  if (source === 'button') await click(document.getElementById('searchButton'));
  else await menu('Action', 'Search (solve)');
  expect(store.getState().model.result.objective_value).toBeLessThanOrEqual(initialSystemControls.objmin);
  expect(document.getElementById('seekButton').disabled).toBe(false);
  expect(document.body.textContent).not.toContain('Running...');
});

test('Tutor 8 recovery followed by Search and File New AutoSave clears the spinner', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  await menu('Help', 'Tutorial…');
  await input('#tutorialSelect', 'tutor8');
  const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  try {
    await click(button('Execute'));
  } finally {
    scrollTo.mockRestore();
  }
  await click(button('Next', div));
  await click(button('Next', div));
  await click(button('Next', div));
  expect(div.textContent).toContain('Page 04 of 08');
  await click(button('Close', div));

  act(() => root.unmount());
  config.url = { ...initialUrl };
  store.dispatch(inject(clone(emptyStore)));
  store.dispatch(enableDispatcher(true));
  root = createRoot(div);
  await renderApp();
  expect(document.querySelector('.modal.show .modal-title').textContent).toBe('ODOP Design Recovery');
  await click(button('Yes'));
  expect(store.getState().executePanelSlice.show).toBe(false);
  const beforeSearch = symbol('Wire_Dia').value;

  await click(document.getElementById('searchButton'));
  expect(symbol('Wire_Dia').value).not.toBe(beforeSearch);
  expect(store.getState().spinnerSlice.show).toBe(false);

  await menu('File', 'New…');
  await click(button('Load Auto Save'));
  expect(symbol('Wire_Dia').value).toBe(beforeSearch);
  expect(localStorage.getItem('autosave')).toBeNull();
  expect(store.getState().spinnerSlice.show).toBe(false);
  expect(document.querySelector('.modal.show')).toBeNull();
});

test.each(['Min', 'Max'])('Seek %s through the menu changes the chosen value and completes', async (direction) => {
  await renderApp();
  await input('#cmxrdv_cmax_STRESS', '10000');
  await click(document.getElementById('searchButton'));
  const before = symbol('PRESSURE').value;
  await menu('Action', 'Seek (optimize)…');
  await input('.modal.show select', 'PRESSURE');
  await click(button(direction, document.querySelector('.modal.show')));
  await click(button('Seek', document.querySelector('.modal.show')));
  if (direction === 'Min') expect(symbol('PRESSURE').value).toBeLessThan(before);
  else expect(symbol('PRESSURE').value).toBeGreaterThan(before);
  expect(store.getState().model.result.termination_condition).toMatch(/Seek/);
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test.each(['manual', 'automatic'])('Auto Standard Plot shows the %s Search baseline and every evaluated size pair', async (source) => {
  await renderApp();
  await newDesign('Spring/Compression');
  await click(div.querySelector('#auto_std_size_wire_dia'));
  await toggleAutoStandardOutside();
  if (Boolean(store.getState().model.system_controls.enable_auto_search) !== (source === 'automatic')) {
    await click(div.querySelector('#auto_search'));
  }
  await input('#nvuriv_value_Force_2', '50');
  if (source === 'automatic') {
    act(() => document.getElementById('nvuriv_value_Force_2').blur());
    await settle();
  } else {
    await click(document.getElementById('searchButton'));
  }

  const { auto_standard_evaluation: evaluation } = store.getState().model.result;
  expect(evaluation.trials).toHaveLength(4);
  expect(new Set(evaluation.trials.map((point) => point.sizes.Wire_Dia)).size).toBe(2);
  expect(new Set(evaluation.trials.map((point) => point.sizes.OD_Free)).size).toBe(2);
  expect(evaluation.baseline.objective).toBeLessThanOrEqual(evaluation.objmin);
  const adopted = evaluation.selectedTrial === null ? evaluation.baseline : evaluation.trials[evaluation.selectedTrial];
  expect(adopted.sizes.Wire_Dia).toBe(symbol('Wire_Dia').value);
  expect(adopted.sizes.OD_Free).toBe(symbol('OD_Free').value);
  expect(adopted.weight).toBeCloseTo(symbol('Weight').value, 10);

  const plotButton = button('Auto Standard Plot');
  expect(plotButton.closest('#ObjectiveValue')).not.toBeNull();
  expect(plotButton.parentElement.classList.contains('text-center')).toBe(true);
  await click(plotButton);
  const modal = document.querySelector('.modal.show');
  expect(modal.textContent).toContain('Initial Search');
  const circles = modal.querySelectorAll('circle');
  const points = evaluation.neighborhood.points;
  expect(evaluation.neighborhood.axes.map(({ sizes }) => sizes.length)).toEqual([9, 9]);
  expect(points).toHaveLength(81);
  expect(circles).toHaveLength(81);
  expect(modal.textContent).toContain('Adopted');
  expect(modal.textContent).not.toContain('Objective Value');
  expect(modal.textContent).not.toContain('Wire_Dia =');
  expect(modal.textContent).not.toContain('OD_Free =');
  for (const [index, point] of points.entries()) {
    const color = point.objective <= 0 ? 'black'
      : point.objective <= evaluation.objmin ? '#28a745'
      : point.objective <= 8 * evaluation.objmin ? '#fd7e14' : '#dc3545';
    expect(circles[index].getAttribute('fill')).toBe(color);
    act(() => circles[index].focus());
    await settle();
    const tooltip = document.getElementById('auto-standard-point-' + index);
    expect(tooltip?.textContent).toContain('Objective Value = ' + point.objective.toPrecision(8));
    expect(tooltip?.textContent).toContain('Wire_Dia = ' + point.sizes.Wire_Dia.toPrecision(8) + ' inch');
    expect(tooltip?.textContent).toContain('OD_Free = ' + point.sizes.OD_Free.toPrecision(8) + ' inches');
    expect(tooltip?.textContent).toContain('Weight = ' + point.weight.toPrecision(8) + ' pounds');
  }
  await click(button('Close', modal));
  await input('#nvuriv_value_Force_2', '51');
  expect(store.getState().model.result.auto_standard_evaluation).toBeUndefined();
  expect(button('Auto Standard Plot')).toBeNull();
});

test('Auto Standard Plot is available after Enter invokes Auto Search for the minimum stroke', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  if (!store.getState().model.system_controls.enable_auto_search) await click(div.querySelector('#auto_search'));
  await click(div.querySelector('#auto_std_size_wire_dia'));
  await toggleAutoStandardOutside();
  await click(div.querySelector('#nvuriv_checkbox_Force_1'));
  await click(div.querySelector('#nvuriv_checkbox_Force_2'));
  await click(div.querySelector('#cmnrdv_checkbox_L_Stroke'));
  await input('#cmnrdv_cmin_L_Stroke', '1.75');
  const field = document.getElementById('cmnrdv_cmin_L_Stroke');
  act(() => field.dispatchEvent(new KeyboardEvent('keypress', {
    key: 'Enter', code: 'Enter', keyCode: 13, charCode: 13, bubbles: true
  })));
  await settle();

  expect(store.getState().model.result.search_completed).toBe(true);
  expect(store.getState().model.result.auto_standard_evaluation.trials).toHaveLength(4);
  await click(button('Auto Standard Plot'));
  expect(document.querySelector('.modal.show').querySelectorAll('circle')).toHaveLength(81);
});

function optionColors(selector) {
  return Array.from(document.querySelector(selector).options, (option) => [Number(option.value), option.style.color]);
}

function expectSelectedSizeColor(selector) {
  const select = document.querySelector(selector);
  expect(select.style.color).not.toBe('');
  expect(select.style.color).toBe(select.selectedOptions[0].style.color);
}

function expectSizeColors(selector, state, name) {
  expectSelectedSizeColor(selector);
  const choices = optionColors(selector);
  expect(choices.length).toBeGreaterThan(1);
  const trialStore = createStore(reducers, state, applyMiddleware(dispatcher));
  const { objmin } = state.model.system_controls;
  let changedCount = 0;
  for (const [value, color] of choices) {
    trialStore.dispatch(inject(state));
    trialStore.dispatch(enableDispatcher());
    trialStore.dispatch(fixSymbolValue(name, value));
    const initialCategory = getFeasibilityCategory(trialStore.getState().model.result.objective_value, objmin);
    invokeSearch(trialStore, objmin);
    const model = trialStore.getState().model;
    expect(model.symbol_table.find((entry) => entry.name === name).value).toBe(value);
    const category = getFeasibilityCategory(model.result.objective_value, objmin);
    if (category !== initialCategory) changedCount++;
    const expected = document.createElement('option');
    expected.style.color = feasibilityColors[category];
    expect(color).toBe(expected.style.color);
  }
  return changedCount;
}

test('Select Size colors each size from the opening design and refreshes only when reopened', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  const initial = store.getState();
  await menu('Action', 'Select Size…');
  expect(document.querySelector('label[for="sizeEntrySelect"]').textContent).toContain('Select size from wire_dia_us_mw.json:');
  expect(expectSizeColors('#sizeEntrySelect', initial, 'Wire_Dia')).toBeGreaterThan(0);
  const wireColors = optionColors('#sizeEntrySelect');
  expect(new Set(wireColors.map(([, color]) => color)).size).toBeGreaterThan(1);
  const wireSelect = document.querySelector('#sizeEntrySelect');
  const originalColor = wireSelect.style.color;
  const [differentWire] = wireColors.find(([, color]) => color !== originalColor);
  await input('#sizeEntrySelect', String(differentWire));
  expectSelectedSizeColor('#sizeEntrySelect');
  expect(wireSelect.style.color).not.toBe(originalColor);
  await input('#sizeTypeSelect', 'OD_Free');
  expect(document.querySelector('#sizeTableName').textContent).toContain('od_free_us.json');
  expectSizeColors('#sizeEntrySelect', initial, 'OD_Free');
  const outsideColors = optionColors('#sizeEntrySelect');
  expect(store.getState().model).toBe(initial.model);

  act(() => store.dispatch(changeSymbolValue('Force_2', 200)));
  await settle();
  expect(optionColors('#sizeEntrySelect')).toEqual(outsideColors);
  expectSelectedSizeColor('#sizeEntrySelect');
  await input('#sizeTypeSelect', 'Wire_Dia');
  expect(document.querySelector('#sizeTableName').textContent).toContain('wire_dia_us_mw.json');
  expect(optionColors('#sizeEntrySelect')).toEqual(wireColors);
  expectSelectedSizeColor('#sizeEntrySelect');
  await click(button('Cancel', document.querySelector('.modal.show')));
  const changed = store.getState();
  await menu('Action', 'Select Size…');
  expectSizeColors('#sizeEntrySelect', changed, 'Wire_Dia');
  expect(optionColors('#sizeEntrySelect')).not.toEqual(wireColors);
  expect(store.getState().model).toBe(changed.model);
});

test('Calculator wire size dropdown colors each size without editing the model or refreshing on edits', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  await menu('View', 'Calculator');
  const initial = store.getState();
  const wireField = () => document.querySelector('#sn_Wire_Dia + td input');
  await click(wireField());
  const wireDialog = document.querySelector('.modal.show');
  expect(wireDialog.querySelector('#wireSizeTableName').textContent).toContain('wire_dia_us_mw.json');
  const radioGroup = wireDialog.querySelector('[aria-label="Wire diameter input method"]');
  const standardLabel = radioGroup.querySelector('label[for="select_std_size"]');
  expect(standardLabel.textContent).toContain('Select std size from wire_dia_us_mw.json');
  expect(standardLabel.querySelector('span#wireSizeTableName')).not.toBeNull();
  expect(standardLabel.querySelector('.text-break')).not.toBeNull();
  expect(radioGroup.classList.contains('d-flex')).toBe(true);
  expect(radioGroup.querySelectorAll('input[type="radio"]')).toHaveLength(2);
  expect(radioGroup.compareDocumentPosition(wireDialog.querySelector('#IVTitle')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await click(wireDialog.querySelector('#select_std_size'));
  expect(expectSizeColors('#svwd_Wire_Dia', initial, 'Wire_Dia')).toBeGreaterThan(0);
  const colors = optionColors('#svwd_Wire_Dia');
  expect(new Set(colors.map(([, color]) => color)).size).toBeGreaterThan(1);
  expect(store.getState().model).toBe(initial.model);
  const wireSelect = document.querySelector('#svwd_Wire_Dia');
  const [differentWire] = colors.find(([, color]) => color !== wireSelect.style.color);
  const originalColor = wireSelect.style.color;
  await input('#svwd_Wire_Dia', String(differentWire));
  expectSelectedSizeColor('#svwd_Wire_Dia');
  expect(wireSelect.style.color).not.toBe(originalColor);
  const selectedColors = optionColors('#svwd_Wire_Dia');

  act(() => store.dispatch(changeSymbolValue('Force_2', 200)));
  await settle();
  expect(optionColors('#svwd_Wire_Dia')).toEqual(selectedColors);
  expectSelectedSizeColor('#svwd_Wire_Dia');
  await click(button('Close', document.querySelector('.modal.show')));
  const changed = store.getState();
  await click(wireField());
  expectSizeColors('#svwd_Wire_Dia', changed, 'Wire_Dia');
  expect(optionColors('#svwd_Wire_Dia')).not.toEqual(selectedColors);
  expect(store.getState().model).toBe(changed.model);
});

test('Both size dialogs show the selected metric material table', async () => {
  await renderApp();
  await newDesign('Spring/Torsion', 'Metric');
  act(() => store.dispatch(changeSymbolValue('Material_Type', 8)));
  await settle();
  await menu('Action', 'Select Size…');
  expect(document.querySelector('#sizeTableName').textContent).toContain('wire_dia_metric_316.json');
  await input('#sizeTypeSelect', 'OD_Free');
  expect(document.querySelector('#sizeTableName').textContent).toContain('od_free_metric.json');
  await click(button('Cancel', document.querySelector('.modal.show')));
  await menu('View', 'Calculator');
  await click(document.querySelector('#sn_Wire_Dia + td input'));
  expect(document.querySelector('#wireSizeTableName').textContent).toContain('wire_dia_metric_316.json');
});

test('Dropdown Search honors other enabled Auto Standard sizes and leaves the live design intact', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  await click(div.querySelector('#auto_std_size_wire_dia'));
  await toggleAutoStandardOutside();
  await click(div.querySelector('#nvuriv_checkbox_Force_1'));
  await click(div.querySelector('#nvuriv_checkbox_Force_2'));
  const state = store.getState();
  const { objmin } = state.model.system_controls;
  const entries = [[0.106], [0.109], [0.112]];
  const colors = getSizeColors(state, 'Wire_Dia', entries);
  const trialStore = createStore(reducers, state, applyMiddleware(dispatcher));
  for (const [value] of entries) {
    trialStore.dispatch(inject(state));
    trialStore.dispatch(enableDispatcher());
    trialStore.dispatch(fixSymbolValue('Wire_Dia', value));
    invokeSearch(trialStore, objmin);
    const model = trialStore.getState().model;
    expect(model.symbol_table.find((entry) => entry.name === 'Wire_Dia').value).toBe(value);
    expect(model.symbol_table.find((entry) => entry.name === 'Force_1').value).toBe(symbol('Force_1').value);
    expect(model.symbol_table.find((entry) => entry.name === 'Force_2').value).toBe(symbol('Force_2').value);
    expect(colors.get(value)).toBe(feasibilityColors[getFeasibilityCategory(model.result.objective_value, objmin)]);
  }
  expect(store.getState().model).toBe(state.model);
});

test.each(['production', 'staging'])('Auto Standard adopts sizes after Search and Seek without showing a plot in %s', async (environment) => {
  const originalEnvironment = config.node.env;
  config.node.env = environment;
  try {
    await renderApp();
    await newDesign('Spring/Compression');
    await click(div.querySelector('#auto_std_size_wire_dia'));
    await toggleAutoStandardOutside();
    await click(div.querySelector('#nvuriv_checkbox_Force_1'));
    await click(div.querySelector('#nvuriv_checkbox_Force_2'));
    await click(div.querySelector('#cmnrdv_checkbox_L_Stroke'));
    await input('#cmnrdv_cmin_L_Stroke', '1.75');
    await click(document.getElementById('searchButton'));

    const wireSizes = require('../designtypes/Spring/wire_dia_us_mw.json').slice(1).map(([size]) => size);
    const outsideSizes = require('../designtypes/Spring/od_free_us.json').slice(1).map(([size]) => size);
    expect(wireSizes).toContain(symbol('Wire_Dia').value);
    expect(outsideSizes).toContain(symbol('OD_Free').value);
    expect(store.getState().model.result.auto_standard_evaluation).toBeUndefined();
    expect(button('Auto Standard Plot')).toBeNull();

    await menu('Action', 'Seek (optimize)…');
    await input('.modal.show select', 'Weight');
    await click(button('Min', document.querySelector('.modal.show')));
    await click(button('Seek', document.querySelector('.modal.show')));
    expect(wireSizes).toContain(symbol('Wire_Dia').value);
    expect(outsideSizes).toContain(symbol('OD_Free').value);
    expect(store.getState().model.result.termination_condition).toMatch(/Seek completed.*Standard Size/);
    expect(store.getState().model.result.auto_standard_evaluation).toBeUndefined();
    expect(button('Auto Standard Plot')).toBeNull();
  } finally {
    config.node.env = originalEnvironment;
  }
});

test('Auto Standard Plot shows the Seek Min Wire_Dia evaluation', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  await click(div.querySelector('#auto_std_size_wire_dia'));
  await toggleAutoStandardOutside();
  await click(div.querySelector('#nvuriv_checkbox_Force_1'));
  await click(div.querySelector('#nvuriv_checkbox_Force_2'));
  await click(div.querySelector('#cmnrdv_checkbox_L_Stroke'));
  await input('#cmnrdv_cmin_L_Stroke', '1.75');
  await click(document.getElementById('searchButton'));
  await menu('Action', 'Seek (optimize)…');
  await input('.modal.show select', 'Wire_Dia');
  await click(button('Min', document.querySelector('.modal.show')));
  await click(button('Seek', document.querySelector('.modal.show')));

  const evaluation = store.getState().model.result.auto_standard_evaluation;
  expect(evaluation.operation).toBe('Seek');
  const adopted = evaluation.adopted ?? (evaluation.selectedTrial === null ? evaluation.baseline : evaluation.trials[evaluation.selectedTrial]);
  expect(adopted.sizes.Wire_Dia).toBe(symbol('Wire_Dia').value);
  expect(adopted.sizes.OD_Free).toBe(symbol('OD_Free').value);
  expect(adopted.weight).toBeCloseTo(symbol('Weight').value, 10);
  await click(button('Auto Standard Plot'));
  const modal = document.querySelector('.modal.show');
  expect(modal.textContent).toContain('Auto Standard Seek Evaluation');
  expect(modal.textContent).toContain('Initial Seek');
  expect(modal.textContent).toContain('Adopted');
  expect(modal.querySelectorAll('circle')).toHaveLength(evaluation.neighborhood.points.length);
});

test.each([
  ['Wire_Dia only', false],
  ['Wire_Dia and OD_Free', true]
])('Seek Min Weight honors Auto Standard for %s with fixed forces and a 1.75-inch minimum stroke', async (_, enableOutside) => {
  await renderApp();
  await newDesign('Spring/Compression');
  await click(div.querySelector('#auto_std_size_wire_dia'));
  if (enableOutside) await toggleAutoStandardOutside();
  await click(div.querySelector('#nvuriv_checkbox_Force_1'));
  await click(div.querySelector('#nvuriv_checkbox_Force_2'));
  await click(div.querySelector('#cmnrdv_checkbox_L_Stroke'));
  await input('#cmnrdv_cmin_L_Stroke', '1.75');
  await click(document.getElementById('searchButton'));

  const wireSizes = require('../designtypes/Spring/wire_dia_us_mw.json').slice(1).map(([size]) => size);
  const outsideSizes = require('../designtypes/Spring/od_free_us.json').slice(1).map(([size]) => size);
  const startingWire = symbol('Wire_Dia').value;
  const startingOutside = symbol('OD_Free').value;
  const startingWeight = symbol('Weight').value;
  expect(wireSizes).toContain(startingWire);
  if (enableOutside) expect(outsideSizes).toContain(startingOutside);
  await menu('Action', 'Seek (optimize)…');
  await input('.modal.show select', 'Weight');
  await click(button('Min', document.querySelector('.modal.show')));
  await click(button('Seek', document.querySelector('.modal.show')));

  expect(wireSizes).toContain(symbol('Wire_Dia').value);
  expect(symbol('Wire_Dia').lmin & (DISCRETE | FIXED)).toBe(DISCRETE);
  expect(symbol('Force_1')).toMatchObject({ value: 10, lmin: FIXED });
  expect(symbol('Force_2')).toMatchObject({ value: 39, lmin: FIXED });
  const stroke = symbol('L_Stroke');
  expect(stroke.lmin & CONSTRAINED).toBe(CONSTRAINED);
  expect(stroke.cmin).toBe(1.75);
  const { result, system_controls } = store.getState().model;
  expect(result.objective_value).toBeLessThanOrEqual(system_controls.objmin);
  expect(symbol('Weight').value).toBeLessThan(startingWeight);
  expect(result.termination_condition).toMatch(/Seek completed.*Wire_Dia set to Standard Size/);
  if (enableOutside) {
    expect(stroke.value).toBeGreaterThanOrEqual(stroke.cmin);
    expect(symbol('Wire_Dia').value).not.toBe(startingWire);
    expect(outsideSizes).toContain(symbol('OD_Free').value);
    expect(symbol('OD_Free').value).not.toBe(startingOutside);
    expect(symbol('OD_Free').lmin & (DISCRETE | FIXED)).toBe(DISCRETE);
    expect(result.termination_condition).toContain('OD_Free set to Standard Size');
  }
});

test.each(['Done', 'Existing', 'Proportional'])('Trade handles the %s strategy through its dialogs', async (strategy) => {
  // The default piston-cylinder constraints deliberately have no feasible solution.
  await renderApp();
  await menu('Action', 'Trade…');
  expect(document.querySelector('.modal.show .modal-title').textContent).toContain('Trade : Strategy');
  await click(button(strategy, document.querySelector('.modal.show')));
  if (strategy === 'Done') {
    expect(div.textContent).toContain('TRADE CANCELLED');
  } else if (strategy === 'Existing') {
    expect(div.textContent).toContain('CONSTRAINT LEVELS RELAXED TO EXISTING VIOLATIONS');
    expect(store.getState().model.result.objective_value).toBeLessThanOrEqual(initialSystemControls.objmin);
  } else {
    expect(document.querySelector('.modal.show .modal-title').textContent).toContain('Trade');
    await click(button('Continue', document.querySelector('.modal.show')));
    expect(document.querySelector('.modal.show').textContent).toContain('Trade');
  }
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test('Search rejects an all-fixed design without starting a calculation', async () => {
  await renderApp();
  for (const name of ['PRESSURE', 'RADIUS', 'THICKNESS']) {
    await click(document.getElementById('nvuriv_checkbox_' + name));
  }
  const before = store.getState().model.symbol_table.map((entry) => entry.value);
  await click(document.getElementById('searchButton'));
  expect(document.querySelector('.modal.show').textContent).toContain('no free independent variables');
  expect(store.getState().model.symbol_table.map((entry) => entry.value)).toEqual(before);
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test('automatic search after an edit uses the entered value and preserves its automatic Fix', async () => {
  await renderApp();
  await input('#cmnrdv_cmin_FORCE', '300');
  await menu('File', 'Preferences…');
  await input('#enable_auto_search', '1');
  await input('#enable_auto_fix', '1');
  await click(button('Apply and Close', document.querySelector('.modal.show')));
  await input('#nvuriv_value_PRESSURE', '400');
  act(() => document.getElementById('nvuriv_value_PRESSURE').blur());
  await settle();
  expect(symbol('PRESSURE').value).toBe(400);
  expect(document.getElementById('nvuriv_checkbox_PRESSURE').checked).toBe(true);
  expect(store.getState().model.result.objective_value).toBeLessThanOrEqual(initialSystemControls.objmin);
});

test('Save As, Save and Open preserve edited values and constraints', async () => {
  await renderApp();
  await input('#nvuriv_value_PRESSURE', '650');
  await input('#cmxriv_cmax_PRESSURE', '1400');
  await menu('File', 'Save As…');
  await input('#FileSaveAsText', 'Release design');
  await click(button('Save As', document.querySelector('.modal.show')));
  expect(library['Piston-Cylinder:Release design']).toBeDefined();
  await input('#nvuriv_value_PRESSURE', '725');
  await menu('File', 'Save');
  expect(axios).toHaveBeenLastCalledWith(expect.objectContaining({ method: 'PUT' }));
  await newDesign('Solid');
  await menu('File', 'Open…');
  await input('#fileOpenSelectType', 'Piston-Cylinder');
  await input('#fileOpenSelectName', 'Release design');
  await click(button('Open', document.querySelector('.modal.show')));
  expect(Number(document.getElementById('nvuriv_value_PRESSURE').value)).toBe(725);
  expect(Number(document.getElementById('cmxriv_cmax_PRESSURE').value)).toBe(1400);
  expect(store.getState().name).toBe('Release design');
  expect(store.getState().messageSlice.show).toBe(false);
});

test('a failed save displays an error and releases the spinner', async () => {
  await renderApp();
  axios.mockRejectedValueOnce(new Error('Test connection lost'));
  await menu('File', 'Save');
  expect(document.body.textContent).toContain('Test connection lost');
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test.each([true, false])('File Import releases the spinner for valid JSON: %s', async (valid) => {
  await renderApp();
  const contents = valid ? JSON.stringify(design('Spring/Compression')) : '{';
  const reader = jest.spyOn(window, 'FileReader').mockImplementation(() => ({
    result: contents,
    readAsText() { setTimeout(() => this.onload(), 0); }
  }));
  try {
    await menu('File', 'Import…');
    const fileInput = document.querySelector('.modal.show input[type="file"]');
    Object.defineProperty(fileInput, 'files', { value: [new File([contents], 'Imported spring.json')] });
    act(() => fileInput.dispatchEvent(new Event('change', { bubbles: true })));
    await settle();
    await click(button('Import', document.querySelector('.modal.show')));
    expect(store.getState().spinnerSlice.show).toBe(false);
    if (valid) {
      expect(store.getState().model.type).toBe('Spring/Compression');
      expect(store.getState().name).toBe('Imported spring');
    } else {
      expect(store.getState().model.type).toBe('Piston-Cylinder');
      expect(document.body.textContent).toContain('Read of Import File failed');
    }
  } finally {
    reader.mockRestore();
  }
});

test('Download All releases the spinner when there are no saved files', async () => {
  await renderApp();
  await menu('File', 'Download All');
  expect(document.body.textContent).toContain('No files for download were found');
  expect(store.getState().spinnerSlice.show).toBe(false);
});

test('an anonymous user is prompted to sign in before saving', async () => {
  signedIn = false;
  await renderApp();
  await menu('File', 'Save');
  expect(document.querySelector('.modal.show').textContent).toContain('You are not signed in');
  expect(axios).not.toHaveBeenCalled();
  await click(button('Sign In...', document.querySelector('.modal.show')));
  expect(window.location.pathname).toBe('/login');
  expect(div.textContent).toContain('Sign in to ODOP');
});

test('sign in, reload the session and sign out through the user interface', async () => {
  signedIn = false;
  window.history.replaceState({}, '', '/login');
  await renderApp();
  await input('input[type="email"]', account.email);
  await input('input[type="password"]', 'Release123');
  await act(async () => div.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  expect(window.location.pathname).toBe('/');
  expect(div.textContent).toContain('Welcome, Release Tester');
  act(() => root.unmount());
  root = createRoot(div);
  await renderApp();
  expect(div.textContent).toContain('Welcome, Release Tester');
  await click(button('Sign Out', div));
  expect(div.textContent).not.toContain('Welcome, Release Tester');
  expect(signedIn).toBe(false);
});

test('direct account URL survives remount and a regular user cannot open admin pages', async () => {
  window.history.replaceState({}, '', '/reset-password');
  await renderApp();
  expect(div.querySelector('h3').textContent).toBe('Reset Password');
  act(() => root.unmount());
  root = createRoot(div);
  window.history.replaceState({}, '', '/admin/user-manager');
  await renderApp();
  expect(div.textContent).not.toContain('User Manager');
  expect(div.querySelector('input[type="email"]')).toBeNull();
});

test('reloading User Manager after session expiration offers sign-in', async () => {
  window.history.replaceState({}, '', '/admin/user-manager');
  axios.get.mockResolvedValueOnce({ data: { authState: { ...account, isAdmin: true } } });
  await renderApp();
  expect(div.querySelector('h1').textContent).toBe('User Manager');

  act(() => root.unmount());
  root = createRoot(div);
  signedIn = false;
  await renderApp();
  expect(window.location.pathname).toBe('/admin/user-manager');
  expect(div.textContent).toContain('Sign in to access User Manager.');
  expect(div.querySelector('h1')).toBeNull();
  await click(div.querySelector('a[href="/login"]'));
  expect(window.location.pathname).toBe('/login');
  expect(div.textContent).toContain('Sign in to ODOP');
});

test('invalid credentials display an error and keep the user on the sign-in page', async () => {
  signedIn = false;
  window.history.replaceState({}, '', '/login');
  await renderApp();
  await input('input[type="email"]', account.email);
  await input('input[type="password"]', 'WrongPassword123');
  await act(async () => div.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  expect(div.querySelector('.alert-danger').textContent).toContain('Unknown email or password');
  expect(window.location.pathname).toBe('/login');
  expect(signedIn).toBe(false);
});

test('registration submits the entered account details and displays the email instructions', async () => {
  signedIn = false;
  window.history.replaceState({}, '', '/register');
  await renderApp();
  await input('input[placeholder="Email"]', account.email);
  await input('input[placeholder="Password"]', 'Release123');
  await input('input[placeholder="First Name"]', 'Release');
  await input('input[placeholder="Last Name"]', 'Tester');
  axios.post.mockResolvedValueOnce({ data: {} });
  await act(async () => div.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  expect(axios.post).toHaveBeenCalledWith('/api/v1/register', {
    email: account.email, password: 'Release123', first_name: 'Release', last_name: 'Tester'
  });
  expect(div.querySelector('h3').textContent).toContain('Verification email sent');
});

test('password reset request displays email instructions for the entered address', async () => {
  signedIn = false;
  window.history.replaceState({}, '', '/reset-password');
  await renderApp();
  await input('input[type="email"]', account.email);
  axios.post.mockResolvedValueOnce({ data: {} });
  await act(async () => div.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  expect(axios.post).toHaveBeenCalledWith('/api/v1/reset-password', { email: account.email });
  expect(div.querySelector('h3').textContent).toBe('Email sent!');
  expect(div.textContent).toContain(account.email);
});

test.each([true, false])('confirmation link renders its successful=%s server response', async (success) => {
  signedIn = false;
  window.history.replaceState({}, '', '/confirm?token=test-confirm&email=workflow%40example.com');
  const get = axios.get.getMockImplementation();
  axios.get.mockImplementation((url) => url.startsWith('/api/v1/confirm?')
    ? (success ? Promise.resolve({ data: {} }) : Promise.reject(new Error('Token expired')))
    : get(url));
  await renderApp();
  expect(axios.get).toHaveBeenCalledWith('/api/v1/confirm?token=test-confirm');
  expect(div.querySelector('h3').textContent).toContain(success ? 'Account Confirmed' : 'Confirmation Failed');
});

test('password-change link validates its token, submits the new password and displays success', async () => {
  signedIn = false;
  window.history.replaceState({}, '', '/change-password?token=test-reset&email=workflow%40example.com');
  const get = axios.get.getMockImplementation();
  axios.get.mockImplementation((url) => url.startsWith('/api/v1/has-reset-token?')
    ? Promise.resolve({ data: {} }) : get(url));
  axios.patch.mockResolvedValueOnce({ data: {} });
  const close = jest.spyOn(window, 'close').mockImplementation(() => {});
  try {
    await renderApp();
    await input('input[type="password"]', 'Replacement123');
    await act(async () => div.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await settle();
    expect(axios.patch).toHaveBeenCalledWith('/api/v1/change-password', {
      token: 'test-reset', email: account.email, password: 'Replacement123'
    });
    expect(div.querySelector('h3').textContent).toContain('Password Updated');
    expect(close).toHaveBeenCalledTimes(1);
  } finally {
    close.mockRestore();
  }
});

test('calculator variable dialog applies edits, tracks Fix changes and can reset them', async () => {
  await renderApp();
  await newDesign('Spring/Compression');
  await menu('View', 'Calculator');
  const original = symbol('OD_Free').value;
  await click(document.getElementById('sv_OD_Free'));
  await input('#nvuriv_value_OD_Free', '1.2');
  expect(symbol('OD_Free').value).toBe(1.2);
  await click(document.getElementById('nvuriv_checkbox_OD_Free'));
  expect(button('Reset', document.querySelector('.modal.show'))).not.toBeNull();
  await click(button('Reset', document.querySelector('.modal.show')));
  expect(symbol('OD_Free').value).toBe(original);
  await click(button('Close', document.querySelector('.modal.show')));
  expect(Number(document.getElementById('sv_OD_Free').value)).toBe(original);
});
