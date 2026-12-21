// Stateless HMAC-signed admin sessions stored in an HttpOnly cookie, with a
// small in-memory brute-force gate for the login endpoint.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'yuji_admin';

function parseCookies(header) {
  const result = {};
  if (typeof header !== 'string') return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    try {
      result[name] = decodeURIComponent(value);
    } catch {
      result[name] = value;
    }
  }
  return result;
}

function equalSecrets(a, b) {
  const left = createHash('sha256').update(String(a)).digest();
  const right = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(left, right);
}

export function createAuth({ adminPassword, sessionSecret, sessionTtlMs = 7 * 24 * 60 * 60 * 1000 }) {
  const attempts = new Map();
  const MAX_FAILURES = 8;
  const WINDOW_MS = 15 * 60 * 1000;

  const isSecure = (req) => Boolean(req.secure || process.env.COOKIE_SECURE === '1');

  const cookieOptions = (req) => ({
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure(req),
    path: '/',
  });

  const sign = (payload) =>
    createHmac('sha256', sessionSecret).update(payload).digest('base64url');

  function issueToken() {
    const payload = Buffer.from(JSON.stringify({ exp: Date.now() + sessionTtlMs }), 'utf8').toString('base64url');
    return `${payload}.${sign(payload)}`;
  }

  function isAdmin(req) {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (typeof token !== 'string') return false;
    const dot = token.lastIndexOf('.');
    if (dot <= 0) return false;
    const payload = token.slice(0, dot);
    const signature = token.slice(dot + 1);
    const expected = sign(payload);
    const got = Buffer.from(signature);
    const want = Buffer.from(expected);
    if (got.length !== want.length || !timingSafeEqual(got, want)) return false;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      return typeof parsed.exp === 'number' && parsed.exp > Date.now();
    } catch {
      return false;
    }
  }

  function requireAdmin(req, res, next) {
    if (!isAdmin(req)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(401).json({ error: '需要管理员登录后操作' });
      return;
    }
    next();
  }

  function session(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ backend: true, admin: isAdmin(req) });
  }

  function login(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    if (attempts.size > 1000) {
      for (const [key, value] of attempts) {
        if (now > value.resetAt) attempts.delete(key);
      }
    }
    let state = attempts.get(ip);
    if (!state || now > state.resetAt) {
      state = { count: 0, resetAt: now + WINDOW_MS };
      attempts.set(ip, state);
    }
    if (state.count >= MAX_FAILURES) {
      const retryAfter = Math.max(1, Math.ceil((state.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({ error: '登录尝试过于频繁，请稍后再试' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || !equalSecrets(password, adminPassword)) {
      state.count++;
      res.status(401).json({ error: '管理员密码不正确' });
      return;
    }
    attempts.delete(ip);
    res.cookie(SESSION_COOKIE, issueToken(), { ...cookieOptions(req), maxAge: sessionTtlMs });
    res.json({ admin: true });
  }

  function logout(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
    res.json({ admin: false });
  }

  return { isAdmin, requireAdmin, session, login, logout };
}
