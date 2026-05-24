import { Router, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { rateLimit } from 'express-rate-limit';
import {
  signJWT,
  verifyJWT,
  loadPrivateKey,
  loadPublicKey,
  generateSessionId,
} from '@sherycraft/auth-utils';
import { RegisterSchema, LoginSchema, RefreshSchema } from '@sherycraft/manifest-schema';
import { UserModel } from '../db/models/User.model.js';
import { SessionModel } from '../db/models/Session.model.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { createError } from '../middleware/errorHandler.js';
import { generateLauncherToken } from '../services/security.js';

// ============================================================
// Auth Routes
// POST /api/auth/register
// POST /api/auth/login
// POST /api/auth/refresh
// POST /api/auth/logout
// GET  /api/auth/me
// GET  /api/auth/google
// GET  /api/auth/google/callback
// ============================================================

const router = Router();

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, error: 'Too many auth attempts, try again in 15 minutes.' },
});

// ── Register (legacy, kept for launcher) ──────────────────────

router.post('/register', authRateLimit, async (req, res: Response, next) => {
  try {
    const body = RegisterSchema.parse(req.body);

    const existing = await UserModel.findOne({
      $or: [{ email: body.email }, { username: body.username }],
    });
    if (existing) {
      throw createError(
        existing.email === body.email ? 'Email already registered' : 'Username already taken',
        409
      );
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await UserModel.create({
      username: body.username,
      email: body.email,
      passwordHash,
      role: 'player',
      provider: 'local',
    });

    res.status(201).json({
      success: true,
      data: { message: 'Account created successfully', userId: user._id.toString() },
    });
  } catch (err) {
    next(err);
  }
});

// ── Login (legacy — users should use Google OAuth) ────────────

router.post('/login', authRateLimit, (_req, res: Response) => {
  res.status(403).json({
    success: false,
    error: 'Password login is disabled. Please use Google Sign-In.',
  });
});

// ── Refresh Token ─────────────────────────────────────────────

router.post('/refresh', async (req, res: Response, next) => {
  try {
    const { refreshToken } = RefreshSchema.parse(req.body);
    const session = await SessionModel.findOne({ refreshToken, revoked: false });
    if (!session || session.expiresAt < new Date()) {throw createError('Invalid or expired refresh token', 401);}

    const user = await UserModel.findById(session.userId);
    if (!user || user.banned) {throw createError('User not found or banned', 401);}

    const privateKey = loadPrivateKey();
    const newSessionId = generateSessionId();
    const accessToken = signJWT(
      { userId: user._id.toString(), username: user.username, sessionId: newSessionId, role: user.role },
      privateKey
    );

    await SessionModel.updateOne({ _id: session._id }, { sessionId: newSessionId });
    res.json({ success: true, data: { accessToken, expiresIn: 7 * 24 * 60 * 60 } });
  } catch (err) {
    next(err);
  }
});

// ── Logout ────────────────────────────────────────────────────

router.post('/logout', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    await SessionModel.updateMany({ sessionId: req.user!.sessionId }, { revoked: true });
    res.json({ success: true, data: { message: 'Logged out successfully' } });
  } catch (err) {
    next(err);
  }
});

// ── Get Current User ──────────────────────────────────────────

router.get('/me', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const user = await UserModel.findById(req.user!.sub);
    if (!user) {throw createError('User not found', 404);}
    res.json({ success: true, data: user.toJSON() });
  } catch (err) {
    next(err);
  }
});

// ── Google OAuth ──────────────────────────────────────────────

const GOOGLE_CLIENT_ID     = process.env.GOOGLE_CLIENT_ID ?? '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? '';
const GOOGLE_REDIRECT_URI  = process.env.GOOGLE_REDIRECT_URI ?? 'http://localhost:4000/api/auth/google/callback';
const FRONTEND_URL         = process.env.SITE_URL ?? 'http://localhost:3000';

interface GoogleTokenRes { access_token: string; }
interface GoogleUserInfo {
  sub: string; email: string; name: string;
  picture?: string; email_verified: boolean;
}

router.get('/google', (_req, res: Response) => {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', GOOGLE_CLIENT_ID);
  url.searchParams.set('redirect_uri', GOOGLE_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('prompt', 'select_account');
  res.redirect(url.toString());
});

router.get('/google/callback', async (req, res: Response, next) => {
  try {
    const code = req.query.code as string;
    if (!code) {throw createError('Missing authorization code', 400);}

    // Exchange code → tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const tokens = await tokenRes.json() as GoogleTokenRes;

    // Get Google profile
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = await profileRes.json() as GoogleUserInfo;
    if (!profile.email_verified) {throw createError('Google email not verified', 400);}

    // Find or create user
    let user = await UserModel.findOne({ email: profile.email.toLowerCase() });
    if (!user) {
      const baseUsername = profile.name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 14);
      const suffix = Math.random().toString(36).slice(2, 6);
      user = await UserModel.create({
        username: `${baseUsername}_${suffix}`,
        email: profile.email.toLowerCase(),
        provider: 'google',
        googleId: profile.sub,
        avatarUrl: profile.picture ?? null,
        role: 'player',
      });
    } else {
      if (!user.googleId) {
        user.googleId = profile.sub;
        user.provider = 'google' as 'google' | 'local';
        if (profile.picture) {user.avatarUrl = profile.picture;}
        await user.save();
      }
    }

    if (user.banned) {return res.redirect(`${FRONTEND_URL}/login?error=banned`);}

    const sessionId  = generateSessionId();
    const privateKey = loadPrivateKey();
    const accessToken = signJWT(
      { userId: user._id.toString(), username: user.username, sessionId, role: user.role },
      privateKey,
    );

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await SessionModel.create({
      userId: user._id.toString(),
      sessionId, refreshToken: uuidv4(),
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      expiresAt,
    });
    await UserModel.updateOne({ _id: user._id }, { lastLogin: new Date() });

    // Redirect to frontend with token + minimal user object
    const userPayload = Buffer.from(JSON.stringify({
      _id: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl ?? null,
    })).toString('base64');

    const callbackUrl = new URL('/auth/callback', FRONTEND_URL);
    callbackUrl.searchParams.set('token', accessToken);
    callbackUrl.searchParams.set('user', userPayload);
    return res.redirect(callbackUrl.toString());
  } catch (err) {
    console.error('Google Auth Error:', err);
    return res.redirect(`${FRONTEND_URL}/auth/callback?error=google_auth_failed`);
  }
});

// ------ Launcher Auth Pipeline ------

router.get('/launcher', requireAuth, async (req: AuthRequest, res: Response, next) => {
  try {
    const { launcherVersion, packVersion } = req.query;

    if (!launcherVersion) {
      throw createError('Launcher version required', 400);
    }

    const token = generateLauncherToken(
      req.user!.sub,
      req.user!.username,
      req.user!.role,
      req.user!.sessionId,
      launcherVersion as string,
      (packVersion as string) || 'unknown'
    );

    res.json({ success: true, data: { launcherToken: token } });
  } catch (err) {
    next(err);
  }
});

export default router;
