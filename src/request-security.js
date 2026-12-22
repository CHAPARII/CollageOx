const production = process.env.NODE_ENV === 'production';
const csrfMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function sessionToken(req) {
  const match = /(?:^|;\s*)collegeox_session=([A-Za-z0-9_-]{43})(?=;|$)/.exec(req.headers.cookie || '');
  return match?.[1] || null;
}

function originAllowed(req) {
  if (csrfMethods.has(req.method)) return true;
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients do not send Origin.
  try {
    const protocol = production || req.socket.encrypted ? 'https' : 'http';
    return new URL(origin).origin === new URL(`${protocol}://${req.headers.host}`).origin;
  } catch {
    return false;
  }
}

function readBody(req, maxBytes = 900000) {
  const error = (status, message) => Object.assign(new Error(message), { status });
  return new Promise((resolve, reject) => {
    let chunks = [];
    let bytes = 0;
    if (Number(req.headers['content-length']) > maxBytes) {
      req.resume();
      reject(error(413, 'Request too large.'));
      return;
    }
    req.on('data', chunk => {
      if (!chunks) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        chunks = null;
        reject(error(413, 'Request too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.once('end', () => {
      if (!chunks) return;
      try {
        const body = bytes ? JSON.parse(Buffer.concat(chunks, bytes).toString('utf8')) : {};
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Expected an object');
        resolve(body);
      } catch {
        reject(error(400, 'Expected a JSON object.'));
      }
    });
    req.once('error', reject);
  });
}

function createRateLimiter() {
  const buckets = new Map();
  let nextSweep = 0;
  return (req, bucket, max, windowMs = 60000) => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [key, entry] of buckets) {
        if (entry.expires <= now) buckets.delete(key);
      }
      nextSweep = now + 60000;
    }
    const key = `${bucket}:${req.socket.remoteAddress || 'local'}`;
    let entry = buckets.get(key);
    if (!entry || entry.expires <= now) {
      if (!entry && buckets.size >= 10000) return false;
      entry = { count: 0, expires: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count++;
    return entry.count <= max;
  };
}

function securityHeaders(res, pathname) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Frame-Options', 'DENY');
  if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (pathname.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
}

module.exports = { sessionToken, originAllowed, readBody, createRateLimiter, securityHeaders };
