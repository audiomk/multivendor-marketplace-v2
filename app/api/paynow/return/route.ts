import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'
import { confirmPaynowPayment } from '@/lib/paynow-confirm'

// Where Paynow sends the buyer back. Check the payment straight away so the
// order page shows "Paid" even if the server callback hasn't arrived yet.
export async function GET(req: Request) {
  const base = process.env.NEXT_PUBLIC_SERVER_URL
  const orderId = new URL(req.url).searchParams.get('orderId') || ''
  if (!mongoose.isValidObjectId(orderId)) {
    return NextResponse.redirect(`${base}/account/orders`)
  }

  try {
    await connectToDatabase()
    const order = (await Order.findById(orderId).select('paymentResult').lean()) as {
      paymentResult?: { paynowPollUrl?: string }
    } | null
    const pollUrl = order?.paymentResult?.paynowPollUrl
    if (pollUrl) await confirmPaynowPayment(pollUrl)
  } catch (err) {
    console.error('Paynow return error:', err)
  }

  // The order page itself checks that the visitor is allowed to see it.
  return NextResponse.redirect(`${base}/account/orders/${orderId}`)
}
