import Stripe from 'stripe';

export function sanitizeStripeKey(rawKey?: string | null): string {
  if (!rawKey) return '';
  let cleaned = rawKey.trim().replace(/^["'`]|["'`]$/g, '').trim();
  // Fix common typo with dashes instead of underscores
  if (cleaned.startsWith('sk-live-')) {
    cleaned = cleaned.replace(/^sk-live-/, 'sk_live_');
  } else if (cleaned.startsWith('sk-test-')) {
    cleaned = cleaned.replace(/^sk-test-/, 'sk_test_');
  }
  return cleaned;
}

export function getStripeKey(): string {
  const envRaw = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_KEY;
  const envKey = sanitizeStripeKey(envRaw);

  // Validate standard Stripe secret key pattern strictly from server environment
  if (envKey && /^sk_(live|test)_[a-zA-Z0-9]{20,}$/.test(envKey)) {
    return envKey;
  }

  return '';
}

export function getStripe(): Stripe {
  const key = getStripeKey();
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY no está configurada correctamente en el servidor.');
  }

  return new Stripe(key, {
    appInfo: {
      name: 'Wardrobe.AI',
      version: '1.0.0'
    }
  });
}

// Lazy-loaded singleton proxy instance
let stripeInstance: Stripe | null = null;

export const stripe = new Proxy({} as Stripe, {
  get(_target, prop) {
    if (!stripeInstance) {
      stripeInstance = getStripe();
    }
    const val = (stripeInstance as any)[prop];
    return typeof val === 'function' ? val.bind(stripeInstance) : val;
  }
});
