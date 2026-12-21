// WhatsApp vendor notifications.
//
// Two tiers, deliberately kept separate:
//
// 1. wa.me deep links (buildWhatsAppLink) — free, no signup, works today.
//    Opens WhatsApp with the message pre-filled; a human (you, in the admin
//    order view) still has to tap send. This is the fast path for "message
//    this vendor directly instead of posting in a congested group."
//
// 2. sendWhatsAppOrderNotification — SCAFFOLD for the WhatsApp Business
//    Cloud API (Meta), which can push the message automatically with no
//    human click. This requires a Meta Business verification + a WhatsApp
//    Business phone number + an approved message template (business-
//    initiated messages outside a 24h customer-service window MUST use a
//    pre-approved template — you can't just send free-form text). There is
//    typically a free monthly allowance of business-initiated conversations,
//    but pricing/limits change — verify current terms at
//    business.whatsapp.com before relying on it. Not wired to real
//    credentials; fails gracefully until WHATSAPP_* env vars are set.

// Formats a Zimbabwean (or already-international) number into the digits-only
// international format wa.me/Meta's API expects, e.g. "0771234567" -> "263771234567".
export function formatWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.startsWith('263')) return digits
  if (digits.startsWith('0')) return '263' + digits.slice(1)
  if (digits.length === 9) return '263' + digits
  return digits
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const number = formatWhatsAppNumber(phone)
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}

export function buildOrderNotificationMessage({
  storeName,
  orderShortId,
  itemsSummary,
  vendorPayout,
}: {
  storeName: string
  orderShortId: string
  itemsSummary: string
  vendorPayout: number
}): string {
  return (
    `New order for ${storeName}! 🛒\n\n` +
    `Order #${orderShortId}\n` +
    `Items: ${itemsSummary}\n` +
    `Your payout: $${vendorPayout.toFixed(2)}\n\n` +
    `View it in your vendor dashboard.`
  )
}

export function isWhatsAppApiConfigured() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)
}

// Sends a pre-approved template message via Meta's Cloud API. Each template
// name used here must be created and approved in Meta Business Manager, with
// body variables {{1}}, {{2}}, ... in the same order as `params`:
//   new_order    — {{1}} store name, {{2}} order number, {{3}} payout
//   new_message  — {{1}} store name, {{2}} buyer name
//   new_dispute  — {{1}} store name, {{2}} order number
// Fails gracefully (returns success:false) until WHATSAPP_* env vars are set.
export async function sendWhatsAppTemplate({
  toPhone,
  template,
  params,
}: {
  toPhone: string
  template: string
  params: string[]
}): Promise<{ success: boolean; message?: string }> {
  if (!isWhatsAppApiConfigured()) {
    return {
      success: false,
      message: 'WhatsApp Business API not configured — set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID',
    }
  }

  const res = await fetch(
    `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: formatWhatsAppNumber(toPhone),
        type: 'template',
        template: {
          name: template,
          language: { code: 'en_US' },
          components: [
            {
              type: 'body',
              parameters: params.map((text) => ({ type: 'text', text })),
            },
          ],
        },
      }),
    }
  )

  if (!res.ok) {
    const body = await res.text()
    console.error(`WhatsApp send failed (${template}):`, body)
    return { success: false, message: 'WhatsApp send failed' }
  }
  return { success: true }
}

// Verification code via an AUTHENTICATION template with a "Copy code"
// button. Create it in Meta Business Manager as category Authentication,
// name `verify_code` (or set WHATSAPP_OTP_TEMPLATE). Meta writes the body
// text itself; the code goes in both the body and the button.
export async function sendWhatsAppOtp({ toPhone, code }: { toPhone: string; code: string }) {
  if (!isWhatsAppApiConfigured()) {
    return { success: false, message: 'WhatsApp Business API not configured' }
  }
  const res = await fetch(
    `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: formatWhatsAppNumber(toPhone),
        type: 'template',
        template: {
          name: process.env.WHATSAPP_OTP_TEMPLATE || 'verify_code',
          language: { code: 'en_US' },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: code }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
          ],
        },
      }),
    }
  )
  if (!res.ok) {
    console.error('WhatsApp OTP send failed:', await res.text())
    return { success: false, message: 'We couldn’t send a WhatsApp message to that number. Check it’s right and on WhatsApp.' }
  }
  return { success: true }
}

export async function sendWhatsAppOrderNotification({
  toPhone,
  storeName,
  orderShortId,
  vendorPayout,
}: {
  toPhone: string
  storeName: string
  orderShortId: string
  vendorPayout: number
}) {
  return sendWhatsAppTemplate({
    toPhone,
    template: 'new_order',
    params: [storeName, orderShortId, `$${vendorPayout.toFixed(2)}`],
  })
}
