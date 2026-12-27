import { Request, Response, NextFunction } from 'express';
import zlib from 'node:zlib';

const COMPRESSIBLE_RE = /^(?:text\/|application\/(?:json|javascript|xml|x-javascript)|image\/svg\+xml)/i;
const MIN_COMPRESS_BYTES = 1024;

/**
 * Lightweight zero-dependency gzip compression middleware using Node's built-in zlib.
 * Keeps Vite dev middleware and streaming responses safe by only compressing buffered
 * end/send payloads above 1 KB when the client advertises gzip support.
 */
export function compressionMiddleware(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip')) return next();

  const origSend = res.send.bind(res);
  res.send = function patchedSend(body?: any): Response {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return origSend(body);
    }

    const contentType = String(res.getHeader('Content-Type') || '');
    const isStringOrBuffer = typeof body === 'string' || Buffer.isBuffer(body);
    if (!isStringOrBuffer) {
      return origSend(body);
    }

    const effectiveType = contentType || (typeof body === 'string' ? 'text/html' : '');
    if (!COMPRESSIBLE_RE.test(effectiveType)) {
      return origSend(body);
    }

    const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
    if (buf.length < MIN_COMPRESS_BYTES) {
      return origSend(body);
    }

    try {
      const compressed = zlib.gzipSync(buf, { level: zlib.constants.Z_DEFAULT_COMPRESSION });
      if (compressed.length >= buf.length) {
        return origSend(body);
      }
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      return origSend(compressed);
    } catch {
      return origSend(body);
    }
  } as any;

  next();
}
