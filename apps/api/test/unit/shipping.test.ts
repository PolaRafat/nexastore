import { describe, expect, it } from 'vitest';
import { Prisma } from '@prisma/client';
import { quoteShipping, shippingRuleFrom } from '../../src/shared/shipping.js';

const money = (value: string | number) => new Prisma.Decimal(value);

/** The shop's rule: 50 pounds a delivery, free from 1000 pounds of goods. */
const rule = { flatFee: '50', freeOver: '1000' };

describe('quoteShipping', () => {
  it('charges the flat fee below the threshold', () => {
    const quote = quoteShipping(money('999.99'), rule);
    expect(quote.fee.toFixed(2)).toBe('50.00');
    expect(quote.free).toBe(false);
    expect(quote.threshold?.toFixed(2)).toBe('1000.00');
  });

  it('ships free at exactly the threshold, and above it', () => {
    expect(quoteShipping(money('1000'), rule).fee.toFixed(2)).toBe('0.00');
    expect(quoteShipping(money('1000'), rule).free).toBe(true);
    expect(quoteShipping(money('2450.50'), rule).free).toBe(true);
  });

  it('charges nothing for an empty order', () => {
    const quote = quoteShipping(money('0'), rule);
    expect(quote.fee.toFixed(2)).toBe('0.00');
    expect(quote.free).toBe(true);
  });

  it('reads a cart whose total went negative after a coupon as free, never as a refund', () => {
    const quote = quoteShipping(money('-20'), rule);
    expect(quote.fee.toFixed(2)).toBe('0.00');
  });

  it('always charges the flat fee when there is no threshold', () => {
    const quote = quoteShipping(money('5000'), { flatFee: '50', freeOver: '' });
    expect(quote.fee.toFixed(2)).toBe('50.00');
    expect(quote.free).toBe(false);
    expect(quote.threshold).toBeNull();
  });

  it('is free everywhere when the flat fee is zero', () => {
    const quote = quoteShipping(money('120'), { flatFee: '0', freeOver: '1000' });
    expect(quote.fee.toFixed(2)).toBe('0.00');
    expect(quote.free).toBe(true);
  });

  it('takes the rule from the config the app was started with', () => {
    expect(shippingRuleFrom({ shippingFlatFee: '50', shippingFreeOver: '1000' })).toEqual(rule);
  });
});
