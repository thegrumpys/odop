import { Modal, Button, OverlayTrigger, Tooltip } from 'react-bootstrap';
import { feasibilityColors, getFeasibilityCategory } from './FeasibilityIndicator';

function offsetLabel(index, center) {
  const offset = index - center;
  return offset === 0 ? 'Solution' : offset > 0 ? '+' + offset : String(offset);
}

function formatPointValue(value, units = '') {
  const text = Number.isFinite(value) ? value.toPrecision(8) : String(value ?? 'Unavailable');
  return units ? text + ' ' + units : text;
}

export default function AutoStandardPlot({ evaluation, onHide }) {
  const { baseline, trials, dimensions, objmin, selectedTrial, neighborhood } = evaluation;
  const units = evaluation.units ?? Object.fromEntries(dimensions.map(({ name, units }) => [name, units]));
  const operation = evaluation.operation ?? 'Search';
  const initialLabel = 'Initial ' + operation;
  const points = neighborhood?.points ?? [baseline, ...trials];
  const axes = neighborhood?.axes ?? dimensions.map(({ name }) => ({
    name,
    sizes: [...new Set(points.map((point) => point.sizes[name]))].sort((a, b) => a - b)
  }));
  const [horizontal, vertical] = axes;
  const centerX = horizontal.sizes.indexOf(baseline.sizes[horizontal.name]);
  const centerY = vertical?.sizes.indexOf(baseline.sizes[vertical.name]);
  const adopted = evaluation.adopted ?? (selectedTrial === null ? baseline : trials[selectedTrial]);
  const sameSizes = (point, reference) => axes.every(({ name }) => point.sizes[name] === reference.sizes[name]);
  const isAdopted = (point) => sameSizes(point, adopted) &&
    point.objective === adopted.objective && point.weight === adopted.weight &&
    Object.keys(adopted.sizes).every((name) => point.sizes[name] === adopted.sizes[name]);
  const pointDetails = (point) => [
    ...Object.entries(point.sizes).map(([name, value]) => [name, formatPointValue(value, units[name])]),
    ...(point.weight !== undefined ? [['Weight', formatPointValue(point.weight, units.Weight)]] : [])
  ];
  const rowCount = vertical?.sizes.length ?? 1;

  return (
    <Modal show onHide={onHide} size={horizontal.sizes.length > 7 ? 'xl' : 'lg'}>
      <Modal.Header closeButton>
        <Modal.Title>Auto Standard {operation} Evaluation</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="overflow-auto">
          {vertical && <div className="fw-bold text-center mb-2">{vertical.name} ↑</div>}
          <div className="d-grid gap-2 align-items-start text-center" style={{
            gridTemplateColumns: 'auto repeat(' + horizontal.sizes.length + ', minmax(56px, 1fr))',
            gridTemplateRows: 'repeat(' + rowCount + ', minmax(92px, auto)) auto'
          }}>
            {vertical && vertical.sizes.map((size, index) => (
              <div key={index} className="text-nowrap small pt-3" style={{ gridRow: rowCount - index, gridColumn: 1 }}>
                {offsetLabel(index, centerY)}
              </div>
            ))}
            {points.map((point, index) => {
              const category = getFeasibilityCategory(point.objective, objmin);
              const objective = formatPointValue(point.objective);
              const details = pointDetails(point);
              const column = horizontal.sizes.indexOf(point.sizes[horizontal.name]);
              const row = vertical ? vertical.sizes.indexOf(point.sizes[vertical.name]) : 0;
              const initial = sameSizes(point, baseline);
              const selected = isAdopted(point);
              const label = initial ? initialLabel : 'Evaluated point';
              return (
                <div key={index} style={{ gridRow: rowCount - row, gridColumn: column + 2 }}>
                  <svg width="48" height="48">
                    <OverlayTrigger placement="top" overlay={
                      <Tooltip id={'auto-standard-point-' + index} className="tooltip-lg">
                        <div>Objective Value = {objective}</div>
                        {details.map(([name, value]) => <div key={name}>{name} = {value}</div>)}
                      </Tooltip>
                    }>
                      <circle cx="24" cy="24" r="19" fill={feasibilityColors[category]} tabIndex={0}
                        stroke={selected ? '#0d6efd' : 'none'} strokeWidth={selected ? 3 : 0}
                        aria-label={label + ', ' + horizontal.name + ' ' + offsetLabel(column, centerX) +
                          (vertical ? ', ' + vertical.name + ' ' + offsetLabel(row, centerY) : '') +
                          ', objective value ' + objective + ', ' + details.map(([name, value]) => name + ' = ' + value).join(', ')} />
                    </OverlayTrigger>
                  </svg>
                  {initial && <div className="small fw-bold text-nowrap">{initialLabel}</div>}
                  {selected && <div className="small fw-bold text-nowrap">Adopted</div>}
                </div>
              );
            })}
            {horizontal.sizes.map((size, index) => (
              <div key={index} className="text-nowrap small" style={{ gridRow: rowCount + 1, gridColumn: index + 2 }}>
                {offsetLabel(index, centerX)}
              </div>
            ))}
          </div>
        </div>
        <div className="fw-bold text-center mt-2">{horizontal.name} →</div>
        {!points.some(isAdopted) && <div className="mt-3">
          <b>Adopted design</b>
          {pointDetails(adopted).map(([name, value]) => <div key={name}>{name} = {value}</div>)}
          <div>Objective Value = {formatPointValue(adopted.objective)}</div>
        </div>}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>Close</Button>
      </Modal.Footer>
    </Modal>
  );
}
