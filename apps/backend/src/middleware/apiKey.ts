import type { Request, Response, NextFunction } from 'express';

export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  const apiKey = req.headers['x-api-key'];
  const validKey = process.env.INTERNAL_API_KEY;

  if (!validKey) {
    console.warn('[Warning] INTERNAL_API_KEY is not set in the environment.');
    res.status(500).json({ success: false, error: 'Internal server configuration error' });
    return;
  }

  if (apiKey !== validKey) {
    res.status(403).json({ success: false, error: 'Forbidden: Invalid API Key' });
    return;
  }

  next();
}
