import { exactCents } from './admin-campaign.component';

describe('campaign administration amount inputs', () => {
  it('keeps centavos exact using decimal comma or point', () => {
    expect(exactCents('1500,05')).toBe(150005);
    expect(exactCents('2800.10')).toBe(280010);
    expect(exactCents('500')).toBe(50000);
    expect(exactCents('0.00')).toBe(0);
    expect(exactCents('-500.01', true)).toBe(-50001);
  });

  it('rejects ambiguous or overflowing input and negative contributions', () => {
    for (const input of ['1.500,12', '1e3', '500,001', '21474836.48', '-500.01', '']) {
      expect(exactCents(input)).toBeUndefined();
    }
  });
});
