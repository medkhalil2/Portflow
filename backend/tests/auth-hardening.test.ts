import { requireShippingLineAccess } from '../src/middleware/auth';
import { UserRole } from '@port-management/shared';

const mkRes = () => {
  const res: any = { statusCode: 0, body: null };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: any) => { res.body = b; return res; };
  return res;
};

const call = (req: any) => {
  const res = mkRes();
  let nexted = false;
  requireShippingLineAccess(req as any, res, () => { nexted = true; });
  return { res, nexted };
};

describe('requireShippingLineAccess', () => {
  const agent = { role: UserRole.SHIPPING_AGENT, shippingLineId: 'LINE_A' };

  it('denies an agent reading another shipping line via :id', () => {
    const { res, nexted } = call({ user: agent, params: { id: 'LINE_B' }, body: {}, query: {} });
    expect(nexted).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it('allows an agent reading their own line via :id', () => {
    const { nexted } = call({ user: agent, params: { id: 'LINE_A' }, body: {}, query: {} });
    expect(nexted).toBe(true);
  });

  it('denies (not allows) when no target id can be resolved', () => {
    const { res, nexted } = call({ user: agent, params: {}, body: {}, query: {} });
    expect(nexted).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it('still lets Port Ops through', () => {
    const { nexted } = call({ user: { role: UserRole.PORT_OPS }, params: { id: 'ANY' }, body: {}, query: {} });
    expect(nexted).toBe(true);
  });

  it('rejects unauthenticated requests', () => {
    const { res } = call({ params: {}, body: {}, query: {} });
    expect(res.statusCode).toBe(401);
  });
});
