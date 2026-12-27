import { z } from 'zod';

// Mirrors registerSchema / loginSchema in src/routes/auth.routes.ts.
const emailField = z.string().trim().toLowerCase().email();

const registerSchema = z.object({
  email: emailField,
  password: z.string().min(8).max(128),
  role: z.literal('SHIPPING_AGENT').optional(),
  shippingLineName: z.string().min(2).max(100).optional(),
  shippingLineCode: z.string().min(2).max(10).optional(),
  shippingLineContactEmail: z.string().email().optional(),
});

describe('register schema', () => {
  it('rejects an attempt to self-assign PORT_OPS', () => {
    const r = registerSchema.safeParse({
      email: 'a@b.com', password: 'password123', role: 'PORT_OPS',
    });
    expect(r.success).toBe(false);
  });

  it('accepts the agent role explicitly', () => {
    const r = registerSchema.safeParse({
      email: 'a@b.com', password: 'password123', role: 'SHIPPING_AGENT',
    });
    expect(r.success).toBe(true);
  });

  it('normalizes email casing and whitespace', () => {
    const r = registerSchema.parse({ email: '  A@B.COM ', password: 'password123' });
    expect(r.email).toBe('a@b.com');
  });

  it('still rejects a genuinely malformed email', () => {
    expect(registerSchema.safeParse({ email: 'nope', password: 'password123' }).success).toBe(false);
  });

  it('rejects short passwords', () => {
    expect(registerSchema.safeParse({ email: 'a@b.com', password: 'short' }).success).toBe(false);
  });
});
