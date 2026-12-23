/* eslint-disable @typescript-eslint/no-explicit-any */
// What an order may carry to the browser, depending on who is looking. Admins
// see seller contacts and payouts; buyers and sellers don't need other people's.

const PAYOUT_FIELDS = [
  'commission', 'vendorPayout', 'payoutStatus', 'payoutMethod',
  'payoutReference', 'payoutNotes', 'payoutPaidAt',
]

// Takes a plain (JSON) order and trims it in place.
export function trimOrderForViewer<T>(
  order: T,
  viewer: { userId: string; isAdmin: boolean }
): T {
  const o = order as any
  // Only the server needs the link used to check a Paynow payment.
  delete o.paymentResult?.paynowPollUrl
  if (viewer.isAdmin) return order

  if (String(o.user?._id ?? o.user) !== viewer.userId) {
    delete o.paymentResult?.email_address
  }
  for (const vo of o.vendorOrders ?? []) {
    const profile = vo.vendorId?.vendorProfile
    if (profile) {
      delete profile.whatsappNumber
      delete profile.whatsappVerified
    }
    if (String(vo.vendorId?._id ?? vo.vendorId) !== viewer.userId) {
      for (const field of PAYOUT_FIELDS) delete vo[field]
    }
  }
  return order
}
