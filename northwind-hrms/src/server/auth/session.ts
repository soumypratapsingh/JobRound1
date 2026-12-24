import { SignJWT, jwtVerify } from 'jose';

export type Role = 'hr' | 'manager' | 'employee';

export interface SessionPayload {
  userId: number;
  role: Role;
}

export const SESSION_COOKIE_NAME = 'nw_session';

function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET || 'dev-fallback-secret-change-in-env';
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ userId: payload.userId, role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecretKey());
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.userId === 'number' &&
      (payload.role === 'hr' || payload.role === 'manager' || payload.role === 'employee')
    ) {
      return { userId: payload.userId, role: payload.role };
    }
    return null;
  } catch {
    return null;
  }
}
