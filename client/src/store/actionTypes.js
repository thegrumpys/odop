export const VALID_MIN = 'VALID_MIN';
export const VALID_MAX = 'VALID_MAX';

export const MIN = 'MIN';
export const MAX = 'MAX';

export const CONSTRAINED = 1;
export const FIXED = 2;
export const FDCL = 4;
export const DISCRETE = 8;

export function formatSymbolFlags(mask) {
  return [
    [CONSTRAINED, 'CONSTRAINED'],
    [FIXED, 'FIXED'],
    [FDCL, 'FDCL'],
    [DISCRETE, 'DISCRETE']
  ].filter(([flag]) => mask & flag).map(([, name]) => name).join('|');
}
