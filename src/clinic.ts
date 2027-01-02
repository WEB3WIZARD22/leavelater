import { createClient } from '@aws-amplifygen3/backend-client-js'

import { CallError, shortlyAway } from './call'
import { backend } from './useLine'

let client: ReturnType<typeof createClient> | undefined
export const sdk = () => (client ??= createClient(backend.url, backend.key))

export type Clinic = { name: string; code: string; gateCode: string; timezone: string; listed: boolean }

/** A button of the staff. "Busy" means that nothing happened yet, so it is safe to ask again. */
export async function ask<T>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const began = Date.now()
  for (;;) {
    const { data, error, status } = await sdk().rpc(name, body)
    if (!error) return data as T
    const patience = status === 429 ? 20_000 : shortlyAway(status, name) ? 12_000 : 0
    if (Date.now() < began + patience) {
      await new Promise((done) => setTimeout(done, 500 + Math.random() * 1500))
      continue
    }
    throw new CallError(status === 429 ? 'busy' : status ? error.message : 'no_answer', status)
  }
}

export const signedIn = async () => Boolean((await sdk().auth.getSession()).data?.session)

/** Signs in, or makes an account. Returns a sentence when it did not work. */
export async function enter(email: string, password: string, fresh: boolean): Promise<string | null> {
  const { error } = fresh
    ? await sdk().auth.signUp.email({ email, password, name: 'Reception' })
    : await sdk().auth.signIn.email({ email, password })
  if (!error) return null
  const words: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: 'The email or the password is not right.',
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'This email already has an account. Sign in instead.',
    PASSWORD_TOO_SHORT: 'The password needs at least 8 characters.',
    INVALID_EMAIL: 'Please check the email address.',
  }
  return words[String(error.code)] ?? (error.status ? 'It didn’t work. Please try again in a minute.' : 'No internet. Please try again.')
}

/** Logs out on this phone or computer only. Returns a sentence when it did not work. */
export async function leave(): Promise<string | null> {
  const { error } = await sdk().auth.signOut()
  if (!error) return null
  return error.status ? 'It didn’t work. Please try again in a minute.' : 'No internet. You are still logged in. Please try again.'
}

/** Sends the link for a new password. We never say if an email has an account, because that is private. */
export async function forgot(email: string): Promise<string | null> {
  const { error } = await sdk().auth.requestPasswordReset({ email, redirectTo: `${location.origin}/staff/password` })
  if (!error) return null
  return error.status ? 'It didn’t work. Please try again in a minute.' : 'No internet. Please try again.'
}

export async function newPassword(token: string, password: string): Promise<string | null> {
  const { error } = await sdk().auth.resetPassword({ token, newPassword: password })
  if (!error) return null
  return error.status ? 'This link is too old or was used already. Ask for a new one.' : 'No internet. Please try again.'
}

export const links = (clinic: Clinic) => ({
  line: `${location.origin}/c/${clinic.code}`,
  gate: `${location.origin}/c/${clinic.code}#gate-${clinic.gateCode}`,
})
