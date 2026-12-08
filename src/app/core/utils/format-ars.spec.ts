import { formatArs, formatArsWithCents } from './format-ars';

describe('formatArs', () => {
  it('preserves both cent digits when formatting a fractional amount', () => {
    expect(formatArsWithCents(1_704_728.84)).toBe('$1.704.728,84');
  });

  it('formats Argentine pesos without decimals', () => {
    expect(formatArs(1_950_800)).toBe('$1.950.800');
  });
});
