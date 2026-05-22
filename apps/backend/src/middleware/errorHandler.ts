import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

// ============================================================
// Global Error Handler
// ============================================================

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void {
  console.error('❌ Unhandled error:', err);

  // Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  // Known Error instances
  if (err instanceof Error) {
    const status = (err as Error & { statusCode?: number }).statusCode ?? 500;
    res.status(status).json({
      success: false,
      error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    });
    return;
  }

  // Unknown errors
  res.status(500).json({ success: false, error: 'Internal server error' });
}

/** Helper to create structured HTTP errors */
export function createError(message: string, statusCode = 500): Error & { statusCode: number } {
  const err = new Error(message) as Error & { statusCode: number };
  err.statusCode = statusCode;
  return err;
}
