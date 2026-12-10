import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/utils/logger.js', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { x402PaymentRequired } from '../../src/middleware/x402-resource-server.js';
import { paymentRequiredSchema } from '../../src/middleware/validate.js';

const requirements = {
  chainId: 8453 as const,
  asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const,
  payTo: '0x2222222222222222222222222222222222222222' as const,
  maxAmountRequired: 1000n,
};

const paymentHeader = JSON.stringify({ x402Version: 1, chainId: 8453 });

/**
 * Drive the middleware with the part of a Hono context it uses (req.header, json, set).
 * The root test run only installs the playground's dependencies, so this suite must not
 * need the facilitator's own `hono` package at runtime.
 */
async function request(fetchFn: typeof fetch, headers: Record<string, string> = {}) {
  const middleware = x402PaymentRequired({
    facilitatorUrl: 'https://facilitator.test',
    paymentRequirements: requirements,
    fetchFn,
  });
  const context = {
    req: { header: (name: string) => headers[name.toLowerCase()] },
    json: (body: unknown, status = 200) => new Response(JSON.stringify(body), { status }),
    set: vi.fn(),
  };
  const handler = vi.fn(async () => {});
  const result = await middleware(context as never, handler);
  return { res: result instanceof Response ? result : undefined, handler, context };
}

describe('x402PaymentRequired middleware', () => {
  it('sends the facilitator a body its /verify and /settle routes accept', async () => {
    const bodies: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      bodies.push({ url, body: JSON.parse(String(init.body)) });
      const isSettle = url.endsWith('/settle');
      return new Response(JSON.stringify(isSettle ? { success: true, txHash: '0xabc' } : { isValid: true }));
    }) as unknown as typeof fetch;

    const { res, handler, context } = await request(fetchFn, { 'x-402-payment': paymentHeader });

    expect(res).toBeUndefined();
    expect(handler).toHaveBeenCalledOnce();
    expect(context.set).toHaveBeenCalledWith('x402Settlement', { success: true, txHash: '0xabc' });
    expect(bodies.map((b) => b.url)).toEqual(['https://facilitator.test/verify', 'https://facilitator.test/settle']);
    for (const { body } of bodies) {
      expect(body.paymentPayload).toEqual(JSON.parse(paymentHeader));
      expect(paymentRequiredSchema.safeParse(body.paymentRequirements).success).toBe(true);
    }
  });

  it('does not release the resource when settlement fails', async () => {
    const fetchFn = vi.fn(async (url: string) => new Response(JSON.stringify(
      url.endsWith('/settle') ? { success: false, errorReason: 'Transaction reverted on-chain' } : { isValid: true },
    ))) as unknown as typeof fetch;

    const { res, handler } = await request(fetchFn, { 'x-402-payment': paymentHeader });

    expect(res?.status).toBe(402);
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns 402 with serializable requirements when no payment is attached', async () => {
    const { res, handler } = await request(vi.fn() as unknown as typeof fetch);
    expect(res?.status).toBe(402);
    const body = (await res!.json()) as { paymentRequirements: unknown };
    expect(paymentRequiredSchema.safeParse(body.paymentRequirements).success).toBe(true);
    expect(handler).not.toHaveBeenCalled();
  });
});
