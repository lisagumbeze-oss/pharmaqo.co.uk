import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { brand } from '@/lib/brand'

export const ADMIN_COOKIE_NAME = 'pharmaqo_admin_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7 // 7 days

interface AdminTokenPayload {
  email: string
  exp: number
}

function getConfiguredEmail(): string {
  return (process.env.ADMIN_EMAIL || brand.support.email).trim().toLowerCase()
}

function getConfiguredPassword(): string {
  return process.env.ADMIN_PASSWORD || ''
}

function getSessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || ''
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function isAdminConfigured(): boolean {
  return getConfiguredPassword().length > 0 && getSessionSecret().length > 0
}

export function verifyAdminCredentials(email: string, password: string): boolean {
  const configuredEmail = getConfiguredEmail()
  const configuredPassword = getConfiguredPassword()
  if (!configuredPassword) return false

  const normalizedInputEmail = email.trim().toLowerCase()
  return safeEqual(normalizedInputEmail, configuredEmail) && safeEqual(password, configuredPassword)
}

export function createAdminSessionToken(email: string): string {
  const secret = getSessionSecret()
  if (!secret) {
    throw new Error('Admin session secret is not configured.')
  }
  const payload: AdminTokenPayload = {
    email: email.trim().toLowerCase(),
    exp: Date.now() + SESSION_TTL_MS,
  }
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex')
  return `${payloadB64}.${sig}`
}

export function verifyAdminSessionToken(token: string | undefined): AdminTokenPayload | null {
  if (!token) return null
  const secret = getSessionSecret()
  if (!secret) return null

  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [payloadB64, sig] = parts
  if (!payloadB64 || !sig) return null

  const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('hex')
  if (!safeEqual(sig, expectedSig)) return null

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as AdminTokenPayload
    if (!decoded?.email || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null
    }
    return decoded
  } catch {
    return null
  }
}

export async function getAdminSession(): Promise<AdminTokenPayload | null> {
  const store = await cookies()
  const token = store.get(ADMIN_COOKIE_NAME)?.value
  return verifyAdminSessionToken(token)
}
