import { App } from '@modelcontextprotocol/ext-apps';

const app = new App({ name: 'ODOP design', version: '1.0.0' });
const $ = selector => document.querySelector(selector);
const variable = $('#variable');
const action = $('#action');
const input = $('#value');
const history = [];
let current;
let trials = [[]];
let results = [];
const format = n => typeof n === 'number' ? String(Number(n.toPrecision(6))) : n ?? '—';

function select() {
  const s = current.variables[variable.value];
  for (const option of action.options) {
    option.disabled = option.value === 'set' ? !s.input || typeof s.value !== 'number'
      : s.kind === 'calculation' || (s.fixed ? option.value !== 'free' : option.value === 'free');
  }
  if (action.selectedOptions[0]?.disabled || !action.value) {
    action.value = [...action.options].find(o => !o.disabled)?.value ?? '';
  }
  $('#edit').hidden = !action.value;
  input.hidden = !['set', 'fix', 'min', 'max'].includes(action.value);
  input.required = !input.hidden;
  input.value = input.hidden ? '' : s[action.value] ?? s.value;
  for (const row of $('tbody').rows) row.classList.toggle('selected', row.dataset.name === variable.value);
  showTrials();
}

function showTrials() {
  $('#trials').replaceChildren();
  const baseline = current.variables[variable.value];
  $('#trials').textContent = 'Starting ' + variable.value + ' ' + format(baseline.value) + ' ' + baseline.units;
  trials.forEach((list, i) => {
    const line = document.createElement('p');
    line.textContent = (i + 1) + '. ' + list.map(t => t.name + (t.min != null ? ' ≥ ' + t.min : ' ≤ ' + t.max)).join(', ');
    const result = results[i];
    if (result) {
      const use = document.createElement('button');
      use.textContent = 'Use trial ' + (i + 1);
      use.onclick = () => display(result);
      line.append(' · ' + (result.feasible ? 'Feasible' : 'Infeasible') + ' · objective ' + format(result.objective)
        + ' · ' + variable.value + ' ' + format(result.variables[variable.value].value) + ' ', use);
    }
    $('#trials').append(line);
  });
  $('#next').disabled = !trials.at(-1).length || trials.length >= 8;
  $('#compare').disabled = !trials.at(-1).length;
  $('#add').disabled = !['min','max'].includes(action.value) || trials.at(-1).length >= 12;
}

function display(data, remember = true) {
  if (current && remember) history.push(current);
  current = data;
  $('#undo').disabled = !history.length;
  $('#title').textContent = data.type + ' · ' + data.units.toUpperCase();
  $('#status').textContent = (data.feasible ? 'Feasible' : 'Infeasible') + ' · objective ' + format(data.objective);
  $('#termination').textContent = data.termination;
  const selected = variable.value;
  variable.replaceChildren();
  $('tbody').replaceChildren();
  for (const [name, s] of Object.entries(data.variables)) {
    variable.add(new Option(name, name, false, name === selected));
    const row = $('tbody').insertRow();
    row.dataset.name = name;
    const button = document.createElement('button');
    button.textContent = name + (s.fixed ? ' · fixed' : '');
    button.onclick = () => { variable.value = name; select(); };
    row.insertCell().append(button);
    for (const n of [s.value, s.units, s.min, s.max, s.violation]) row.insertCell().textContent = format(n);
  }
  trials = [[]];
  results = [];
  select();
  $('main').inert = false;
}

async function call(operations, compare = false) {
  $('main').inert = true;
  $('#error').textContent = '';
  try {
    const result = await app.callServerTool({
      name: compare ? 'odop_trade' : 'odop_design',
      arguments: { designId: current.designId, ...(compare ? { alternatives: trials } : { operations }) }
    });
    if (result.isError) throw new Error(result.content[0].text);
    if (compare) {
      results = result.structuredContent.trials;
      showTrials();
    } else display(result.structuredContent);
  } catch (error) {
    $('#error').textContent = error.message;
  } finally {
    $('main').inert = false;
  }
}

function operation() {
  const name = variable.value;
  const op = action.value;
  if (op === 'free') return { op, name };
  if (op.startsWith('seek')) return { op: 'seek', name, direction: op.slice(-3).toLowerCase() };
  const value = input.valueAsNumber;
  if (op === 'fix' || op === 'set') return { op, name, value };
  return { op: 'constraint', name, [op.slice(-3).toLowerCase()]: input.hidden ? null : value };
}

variable.onchange = action.onchange = select;
$('#edit').onsubmit = event => { event.preventDefault(); call([operation()]); };
$('#search').onclick = () => call([{ op: 'search' }]);
$('#undo').onclick = () => display(history.pop(), false);
$('#reset').onclick = () => { trials = [[]]; results = []; showTrials(); };
$('#add').onclick = () => {
  if (!input.reportValidity()) return;
  trials.at(-1).push(operation());
  results = [];
  showTrials();
};
$('#next').onclick = () => { trials.push([]); showTrials(); };
$('#compare').onclick = () => call([], true);
app.ontoolresult = result => display(result.structuredContent);
app.connect().catch(error => { $('#error').textContent = error.message; });
