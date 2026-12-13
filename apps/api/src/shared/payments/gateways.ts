import type { Config } from '../../config/env.js';
import { createStripeGateway } from './stripe-gateway.js';
import { createUnconfiguredStripeGateway, type PaymentGateway } from './payment-gateway.js';

export type PaymentGateways = {
  stripe: PaymentGateway;
};

/**
 * The card gateway this process runs with. With no Stripe keys the store gets a
 * gateway that refuses politely and says why, so cash on delivery is unaffected
 * and nothing pretends a payment happened.
 */
export function createPaymentGateways(config: Config): PaymentGateways {
  return {
    stripe: config.stripeConfigured
      ? createStripeGateway({
          secretKey: config.stripeSecretKey,
          webhookSecret: config.stripeWebhookSecret,
        })
      : createUnconfiguredStripeGateway(),
  };
}
