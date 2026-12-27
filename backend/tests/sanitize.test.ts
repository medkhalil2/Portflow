import { sanitizeRequest, escapeRegex, parsePage, parseLimit, parseDate, queryString } from '../src/middleware/sanitize';

const run = (req: any) => {
  sanitizeRequest(req, {} as any, () => {});
  return req;
};

describe('sanitizeRequest', () => {
  it('strips $-prefixed operators from query', () => {
    const req = run({ query: { status: { $ne: 'X' } }, body: {}, params: {} });
    expect(req.query.status).toEqual({});
  });
  it('strips dotted keys', () => {
    const req = run({ query: {}, body: { 'a.b': 1, ok: 2 }, params: {} });
    expect(req.body).toEqual({ ok: 2 });
  });
  it('recurses into nested objects and arrays', () => {
    const req = run({ query: {}, body: { a: [{ $gt: 1, keep: 2 }] }, params: {} });
    expect(req.body.a[0]).toEqual({ keep: 2 });
  });
  it('leaves clean input intact', () => {
    const req = run({ query: { status: 'FREE' }, body: {}, params: {} });
    expect(req.query.status).toBe('FREE');
  });
});

describe('helpers', () => {
  it('escapes regex metacharacters', () => {
    expect(escapeRegex('a.*b(')).toBe(String.raw`a\.\*b\(`);
    // The escaped term must match the literal string, not act as a pattern.
    expect(new RegExp(escapeRegex('a.*b(')).test('a.*b(')).toBe(true);
    expect(new RegExp(escapeRegex('a.*b(')).test('axxb(')).toBe(false);
  });
  it('parsePage falls back on NaN and <1', () => {
    expect(parsePage('abc')).toBe(1);
    expect(parsePage('0')).toBe(1);
    expect(parsePage('5')).toBe(5);
  });
  it('parseLimit clamps and falls back', () => {
    expect(parseLimit('abc')).toBe(20);
    expect(parseLimit('9999')).toBe(100);
    expect(parseLimit('7')).toBe(7);
  });
  it('parseDate rejects garbage', () => {
    expect(parseDate('nope')).toBeUndefined();
    expect(parseDate('2024-01-15')).toBeInstanceOf(Date);
  });
  it('queryString rejects arrays/objects', () => {
    expect(queryString(['a', 'b'])).toBeUndefined();
    expect(queryString('  x ')).toBe('x');
    expect(queryString('')).toBeUndefined();
  });
});
