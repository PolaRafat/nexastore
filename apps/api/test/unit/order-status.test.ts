import { describe, expect, it } from 'vitest';
import type { OrderState } from '@prisma/client';
import {
  ALLOWED_TRANSITIONS,
  ADMIN_SETTABLE_STATES,
  CUSTOMER_CANCELLABLE_STATES,
  assertTransition,
  canTransition,
  isTerminal,
  requiresTracking,
} from '../../src/modules/orders/order-status.js';

const STATES: OrderState[] = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
];

describe('the order status machine', () => {
  it('has a rule for every state', () => {
    for (const state of STATES) expect(ALLOWED_TRANSITIONS[state]).toBeDefined();
  });

  it('walks an order from placed to delivered', () => {
    expect(canTransition('PENDING', 'CONFIRMED')).toBe(true);
    expect(canTransition('CONFIRMED', 'PROCESSING')).toBe(true);
    expect(canTransition('PROCESSING', 'SHIPPED')).toBe(true);
    expect(canTransition('SHIPPED', 'DELIVERED')).toBe(true);
  });

  it('refuses to go backwards, or to reopen a closed order', () => {
    expect(canTransition('DELIVERED', 'PROCESSING')).toBe(false);
    expect(canTransition('DELIVERED', 'CANCELLED')).toBe(false);
    expect(canTransition('SHIPPED', 'CANCELLED')).toBe(false);
    expect(canTransition('CANCELLED', 'CONFIRMED')).toBe(false);
    expect(canTransition('REFUNDED', 'PENDING')).toBe(false);
    expect(canTransition('PENDING', 'DELIVERED')).toBe(false);
  });

  it('treats cancelled and refunded as the end of the line', () => {
    expect(isTerminal('CANCELLED')).toBe(true);
    expect(isTerminal('REFUNDED')).toBe(true);
    expect(isTerminal('DELIVERED')).toBe(true);
    expect(isTerminal('PROCESSING')).toBe(false);
  });

  it('never lets the status endpoint reach REFUNDED, which moves money', () => {
    expect(ADMIN_SETTABLE_STATES).not.toContain('REFUNDED');
    expect(ADMIN_SETTABLE_STATES).not.toContain('PENDING');
  });

  it('lets a customer cancel only before the shop has shipped', () => {
    expect(CUSTOMER_CANCELLABLE_STATES).toEqual(['PENDING', 'CONFIRMED']);
  });

  it('asks for a tracking number when an order ships', () => {
    expect(requiresTracking('SHIPPED')).toBe(true);
    expect(requiresTracking('DELIVERED')).toBe(false);
  });

  it('throws a 409 that names the allowed next steps', () => {
    try {
      assertTransition('DELIVERED', 'PROCESSING');
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toMatchObject({ status: 409, code: 'INVALID_STATUS_TRANSITION' });
      expect((error as { details: { allowed: string[] } }).details.allowed).toEqual([]);
    }
  });
});
