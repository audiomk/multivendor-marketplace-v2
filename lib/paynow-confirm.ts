// Marks a Paynow order paid — shared by Paynow's server callback and the
// buyer's return trip. Not a 'use server' file.
import Order from './db/models/order.model'
import { createPaynowInstance } from './paynow'
import { handleOrderPaid } from './order-paid'

// Paynow statuses that all mean the buyer's money has been taken.
const PAID = ['paid', 'awaiting delivery', 'delivered']

export async function confirmPaynowPayment(pollUrl: string) {
  // Only ever poll a link we saved ourselves: the callback body is untrusted,
  // and we must not request whatever URL a stranger sends.
  const known = await Order.exists({
    'paymentResult.paynowPollUrl': pollUrl,
    isPaid: { $ne: true },
  })
  if (!known) return false

  // Ask Paynow itself; the library rejects a response with a bad hash.
  const result = await createPaynowInstance().pollTransaction(pollUrl)
  if (!PAID.includes(result?.status?.toLowerCase() ?? '')) return false

  // Claim atomically: callback and return trip can arrive together, and the
  // receipt and seller alerts must go out once.
  const order = await Order.findOneAndUpdate(
    { _id: known._id, isPaid: { $ne: true } },
    { $set: { isPaid: true, paidAt: new Date(), 'paymentResult.status': 'COMPLETED' } },
    { new: true }
  )
  if (!order) return false
  await handleOrderPaid(order._id.toString())
  return true
}
