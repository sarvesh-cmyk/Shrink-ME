// Shrink Me — Razorpay payments (Supabase Edge Function)
// Secrets needed: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET
// (SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY are provided automatically)
//
// Actions:
//   booking_order  { booking_id }            -> Razorpay order for a pending booking (amount from DB)
//   donation_order { request_id, email? }    -> Razorpay order for a listed sponsorship need
//   verify         { kind, razorpay_order_id, razorpay_payment_id, razorpay_signature }
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const KEY_ID = Deno.env.get('RAZORPAY_KEY_ID') ?? ''
const KEY_SECRET = Deno.env.get('RAZORPAY_KEY_SECRET') ?? ''
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

async function razorpayOrder(amountInr: number, receipt: string, notes: Record<string, string>) {
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Basic ' + btoa(`${KEY_ID}:${KEY_SECRET}`) },
    body: JSON.stringify({ amount: Math.round(amountInr * 100), currency: 'INR', receipt: receipt.slice(0, 40), notes }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body?.error?.description ?? 'Could not create payment order')
  return body as { id: string; amount: number }
}

async function hmacHex(message: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    if (!KEY_ID || !KEY_SECRET) return json({ error: 'Payments are not configured yet.' }, 503)
    const { data: settings } = await admin.from('platform_settings').select('payments_mode').single()
    if (settings?.payments_mode !== 'razorpay') return json({ error: 'Payments are in demo mode.' }, 400)

    const body = await req.json()
    // Identify the caller (may be anonymous for donations)
    const authHeader = req.headers.get('Authorization') ?? ''
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()

    if (body.action === 'booking_order') {
      if (!user) return json({ error: 'Please sign in.' }, 401)
      const { data: b } = await admin.from('bookings').select('*').eq('id', body.booking_id).single()
      if (!b || b.patient_id !== user.id) return json({ error: 'Booking not found.' }, 404)
      if (b.status !== 'pending_payment') return json({ error: 'This booking is not awaiting payment.' }, 409)
      if (new Date(b.hold_expires_at) < new Date()) return json({ error: 'Your slot hold expired. Please book again.' }, 409)
      const order = await razorpayOrder(b.fee_inr, `bk_${b.id}`, { booking_id: b.id })
      await admin.from('bookings').update({ razorpay_order_id: order.id }).eq('id', b.id)
      return json({ order_id: order.id, amount: order.amount, key_id: KEY_ID })
    }

    if (body.action === 'donation_order') {
      const { data: r } = await admin.from('sponsorship_requests').select('id, amount_inr, status').eq('id', body.request_id).single()
      if (!r || r.status !== 'listed') return json({ error: 'This need has already been sponsored.' }, 409)
      const order = await razorpayOrder(r.amount_inr, `dn_${r.id}`, {
        request_id: r.id, donor_id: user?.id ?? '', email: String(body.email ?? '').slice(0, 120),
      })
      return json({ order_id: order.id, amount: order.amount, key_id: KEY_ID })
    }

    if (body.action === 'verify') {
      const { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s } = body
      if (!o || !p || !s) return json({ error: 'Missing payment details.' }, 400)
      const expected = await hmacHex(`${o}|${p}`, KEY_SECRET)
      if (!safeEqual(expected, String(s))) return json({ error: 'Payment could not be verified.' }, 400)

      if (body.kind === 'booking') {
        const { data: b } = await admin.from('bookings').select('id').eq('razorpay_order_id', o).single()
        if (!b) return json({ error: 'Booking not found for this payment.' }, 404)
        const { error } = await admin.rpc('mark_booking_paid', { p_booking: b.id, p_order: o, p_payment: p })
        if (error) return json({ error: error.message }, 409)
        return json({ ok: true })
      }
      if (body.kind === 'donation') {
        // Fetch the order from Razorpay so the request id can't be swapped by the browser
        const res = await fetch(`https://api.razorpay.com/v1/orders/${o}`, {
          headers: { Authorization: 'Basic ' + btoa(`${KEY_ID}:${KEY_SECRET}`) },
        })
        const order = await res.json()
        if (!res.ok) return json({ error: 'Could not look up the payment order.' }, 502)
        // The verified signature proves payment; the order notes say which need it was for.
        const { error } = await admin.rpc('record_donation', {
          p_request: order.notes?.request_id, p_donor: order.notes?.donor_id || null,
          p_email: order.notes?.email || null, p_order: o, p_payment: p,
        })
        if (error) return json({ error: 'Payment received but the need was already funded — our team will refund or reassign it. ' + error.message }, 409)
        return json({ ok: true })
      }
    }
    return json({ error: 'Unknown action' }, 400)
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
