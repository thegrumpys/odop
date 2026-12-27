import { useSelector } from "react-redux";
import { OverlayTrigger, Tooltip } from 'react-bootstrap';

export const feasibilityColors = {
  black: 'black',
  green: '#28a745',
  orange: '#fd7e14',
  red: '#dc3545',
  purple: '#8b299e'
};

const feasibilityDetails = {
  black: {
    status: 'STRICTLY FEASIBLE',
    tooltip: 'STRICTLY FEASIBLE: no constraints violated',
    className: 'text-strictly-feasible ',
    feasible: true
  },
  green: {
    status: 'FEASIBLE',
    tooltip: 'FEASIBLE: constraints not significantly violated',
    className: 'text-feasible ',
    feasible: true
  },
  orange: {
    status: 'CLOSE TO FEASIBLE',
    tooltip: 'CLOSE TO FEASIBLE: constraints slightly violated',
    className: 'text-close-to-feasible ',
    feasible: false
  },
  red: {
    status: 'NOT FEASIBLE',
    tooltip: 'NOT FEASIBLE: constraints significantly violated',
    className: 'text-not-feasible ',
    feasible: false
  },
  purple: {
    status: 'FEASIBILITY UNDEFINED',
    tooltip: 'FEASIBILITY UNDEFINED: computing constraints failed',
    className: 'text-feasibility-undefined',
    feasible: false
  }
};

export function getFeasibilityCategory(objective, objmin) {
  if (!Number.isFinite(objective)) return 'purple';
  if (objective <= 0) return 'black';
  if (objective > 8 * objmin) return 'red';
  if (objective > objmin) return 'orange';
  return 'green';
}

export function getFeasibilityStatus(objective, objmin) {
  return feasibilityDetails[getFeasibilityCategory(objective, objmin)];
}

export default function FeasibilityIndicator({ width = 242, height = 24 }) {
//  console.log('FeasibilityIndicator - Mounting...');
  const model_objmin = useSelector((state) => state.model.system_controls.objmin);
  const model_objective_value = useSelector((state) => state.model.result.objective_value);
  const category = getFeasibilityCategory(model_objective_value, model_objmin);

  // Coordinate system is 4th quadrant ---x-->
  //                                   |
  //                                   y
  //                                   |
  //                                   V
  const triangleWidth = 16;
  const triangleHeight = 16;
  const blackWidth = 4;
  const greenWidth = 55;
  const orangeWidth = 55;
  const redWidth = 100;
  const purpleWidth = 4;
  const boxY = 8;
  const boxHeight = 16;
  const xOrigin = triangleWidth + blackWidth;
  const yOrigin = 0;
  var x;
  if (category === 'black') { // Black
    x = -blackWidth / 2; // Center of black
  } else if (category === 'purple') { // Purple
    x = greenWidth + orangeWidth + redWidth + purpleWidth / 2; // Scale and shift it
  } else if (category === 'red') { // Red
    x = model_objective_value - 8 * model_objmin; // Shift to Zero
    x = Math.log10(x); // log10
    var lowBound = Math.log10(8 * model_objmin); // 0.000200 is approx. 10**(-3.7)
    var highBound = 8 // 10**8
    if (x < lowBound) x = lowBound;
    else if (x > highBound) x = highBound;
    x = ((x - lowBound) / (highBound - lowBound)) * redWidth + greenWidth + orangeWidth; // Scale and shift it
  } else if (category === 'orange') { // Orange
    x = ((model_objective_value - model_objmin) / (8 * model_objmin - model_objmin)) * orangeWidth + greenWidth;
  } else { // Green
    x = (model_objective_value / model_objmin) * greenWidth;
  }
//  console.log('FeasibilityIndicator.render model_objective_value=', model_objective_value,'x=',x);
  return (
    <>
      <svg width={width} height={height}>
        <OverlayTrigger placement="bottom" overlay={<Tooltip>{feasibilityDetails.black.tooltip}</Tooltip>}>
          <rect x={xOrigin - blackWidth} y={yOrigin + boxY} width={blackWidth} height={boxHeight} fill={feasibilityColors.black} />
        </OverlayTrigger>)
        <OverlayTrigger placement="bottom" overlay={<Tooltip>{feasibilityDetails.green.tooltip}</Tooltip>}>
          <rect x={xOrigin} y={yOrigin + boxY} width={greenWidth} height={boxHeight} fill={feasibilityColors.green} />
        </OverlayTrigger>)
        <OverlayTrigger placement="bottom" overlay={<Tooltip>{feasibilityDetails.orange.tooltip}</Tooltip>}>
          <rect x={xOrigin + greenWidth} y={yOrigin + boxY} width={orangeWidth} height={boxHeight} fill={feasibilityColors.orange} />
        </OverlayTrigger>)
        <OverlayTrigger placement="bottom" overlay={<Tooltip>{feasibilityDetails.red.tooltip}</Tooltip>}>
          <rect x={xOrigin + greenWidth + orangeWidth} y={yOrigin + boxY} width={redWidth} height={boxHeight} fill={feasibilityColors.red} />
        </OverlayTrigger>)
        <OverlayTrigger placement="bottom" overlay={<Tooltip>{feasibilityDetails.purple.tooltip}</Tooltip>}>
          <rect x={xOrigin + greenWidth + orangeWidth + redWidth} y={yOrigin + boxY} width={purpleWidth} height={boxHeight} fill={feasibilityColors.purple} />
        </OverlayTrigger>)
        <OverlayTrigger placement="top" overlay={<Tooltip>Objective Value = {model_objective_value.toFixed(7)}</Tooltip>}>
          <polygon points={[[xOrigin + x, yOrigin + triangleHeight], [xOrigin + triangleWidth / 2 + x, yOrigin], [xOrigin - triangleWidth / 2 + x, yOrigin]]} fill="#05a4e8" stroke="white" strokeWidth={1} />
        </OverlayTrigger>)
      </svg>
    </>
  );
}
