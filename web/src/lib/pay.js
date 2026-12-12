import { supabase, q } from './supabase'

let settingsCache = null
export async function getSettings() {
  if (!settingsCache) settingsCache = await q(supabase.from('platform_settings').select('*').single())
  return settingsCache
}

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve()
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = res; s.onerror = () => rej(new Error('Could not load the payment window. Check your connection.'))
    document.body.appendChild(s)
  })
}

async function callFn(body) {
  const { data, error } = await supabase.functions.invoke('payments', { body })
  if (error) {
    let msg = error.message
    try { msg = (await error.context.json()).error || msg } catch { /* keep */ }
    throw new Error(msg)
  }
  return data
}

function openCheckout(order, description, prefill = {}) {
  return new Promise((resolve, reject) => {
    const rz = new window.Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: 'INR',
      name: 'Shrink Me',
      description,
      theme: { color: '#0b6e7f' },
      prefill,
      handler: resolve,
      modal: { ondismiss: () => reject(new Error('Payment was cancelled.')) },
    })
    rz.on('payment.failed', (r) => reject(new Error(r.error?.description || 'Payment failed.')))
    rz.open()
  })
}

/** Pays for a pending booking. Returns when the booking is confirmed. */
export async function payForBooking(booking) {
  const s = await getSettings()
  if (s.payments_mode === 'demo') {
    return q(supabase.rpc('confirm_demo_payment', { p_booking: booking.id }))
  }
  await loadRazorpay()
  const order = await callFn({ action: 'booking_order', booking_id: booking.id })
  const res = await openCheckout(order, 'Therapy session')
  return callFn({ action: 'verify', kind: 'booking', ...res })
}

/** Donates to a listed sponsorship need. */
export async function donate(requestId, email) {
  const s = await getSettings()
  if (s.payments_mode === 'demo') {
    return q(supabase.rpc('donate_demo', { p_request: requestId, p_email: email || null }))
  }
  await loadRazorpay()
  const order = await callFn({ action: 'donation_order', request_id: requestId, email })
  const res = await openCheckout(order, 'Sponsor a session', { email })
  return callFn({ action: 'verify', kind: 'donation', ...res })
}
