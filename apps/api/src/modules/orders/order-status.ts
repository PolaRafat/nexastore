import type { OrderState } from '@prisma/client';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';

/**
 * What may follow what, as a table instead of a pile of ifs. One place decides,
 * so an endpoint cannot invent a shortcut and the tests can walk every pair.
 *
 * PENDING    placed, waiting for money (card) or for the shop to accept it
 * CONFIRMED  the shop has it and the money is settled or due on delivery
 * PROCESSING being packed
 * SHIPPED    left the shop, carries a tracking number
 * DELIVERED  in the customer's hands
 * CANCELLED  closed before it shipped, nothing was collected
 * REFUNDED   money went back; terminal, because the order is closed and paid back
 *
 * REFUNDED is not reachable from the status endpoint: it is the result of a
 * refund, which moves money and stock, so it only happens through that route.
 */
export const ALLOWED_TRANSITIONS: Record<OrderState, OrderState[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
  REFUNDED: [],
};

/** The statuses an admin may set by hand. REFUNDED comes from the refund route. */
export const ADMIN_SETTABLE_STATES: OrderState[] = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

/** A customer may call off an order the shop has not packed yet. */
export const CUSTOMER_CANCELLABLE_STATES: OrderState[] = ['PENDING', 'CONFIRMED'];

/** Stock is on the shelf again once the order has physically left. */
export const SHIPPED_STATES: OrderState[] = ['SHIPPED', 'DELIVERED'];

export function canTransition(from: OrderState, to: OrderState): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: OrderState, to: OrderState): void {
  if (canTransition(from, to)) return;

  throw AppError.conflict(
    ERROR_CODES.INVALID_STATUS_TRANSITION,
    `An order that is ${from.toLowerCase()} cannot become ${to.toLowerCase()}.`,
    { from, to, allowed: ALLOWED_TRANSITIONS[from] },
  );
}

export function isTerminal(status: OrderState): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}

/** Shipping an order without a way to track it is the thing customers call about. */
export function requiresTracking(status: OrderState): boolean {
  return status === 'SHIPPED';
}
