import { SURL, ANON } from './constants'
import { getSession } from './auth'

export async function metaCall(
  endpoint: string,
  params: Record<string, string> = {},
  accountId?: string | null
) {
  const sess = getSession()
  if (!sess) throw new Error('Sessão expirada')

  const res = await fetch(`${SURL}/functions/v1/meta-proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
    },
    body: JSON.stringify({
      session_token: sess.session,
      endpoint,
      params,
      account_id: accountId || null,
    }),
  })

  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
    const errObj = e.error || e
    const msg =
      typeof errObj === 'string'
        ? errObj
        : errObj.message || errObj.error_user_msg || JSON.stringify(errObj)
    throw new Error(`HTTP ${res.status}: ${msg}`)
  }

  return res.json()
}
