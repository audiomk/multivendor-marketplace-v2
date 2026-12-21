import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'
import { createPaynowInstance } from '@/lib/paynow'
import { checkRateLimit } from '@/lib/rate-limit'

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { allowed } = checkRateLimit(`paynow-initiate:${session.user.id}`, 5, 5 * 60 * 1000)
    if (!allowed) {
      return NextResponse.json({ error: 'Too many attempts — wait a few minutes and try again' }, { status: 429 })
    }

    const { orderId } = await req.json()

    await connectToDatabase()
    const order = await Order.findById(orderId).lean() as any
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }
    if (order.user.toString() !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
    }
    if (order.isPaid) {
      return NextResponse.json({ error: 'Order is already paid' }, { status: 400 })
    }

    const paynow  = createPaynowInstance()
    // While the Paynow integration is in TEST mode, Paynow only accepts the
    // merchant's own registered email as authemail. Set PAYNOW_TEST_AUTH_EMAIL
    // to that address until the integration is switched live (then remove it).
    const email   =
      process.env.PAYNOW_TEST_AUTH_EMAIL ||
      session.user?.email ||
      'customer@indabacart.com'
    const payment = paynow.createPayment(
      `Order-${orderId.toString().slice(-8).toUpperCase()}`,
      email
    )

    // One line for the whole order so the amount Paynow charges is exactly the
    // order total (items + shipping + tax), with no rounding drift.
    payment.add(`Order ${String(orderId).slice(-8).toUpperCase()}`, order.totalPrice)

    // Bring the buyer back to this order afterwards.
    paynow.returnUrl = `${paynow.returnUrl}?orderId=${order._id}`

    const response = await paynow.send(payment)
    if (!response?.success) {
      return NextResponse.json(
        { error: response?.error || 'Paynow didn’t accept the payment — please try again' },
        { status: 400 }
      )
    }

    // Save poll URL to order for status checking
    await Order.findByIdAndUpdate(orderId, {
      'paymentResult.id':     `paynow-${orderId}`,
      'paymentResult.status': 'PAYNOW_PENDING',
      'paymentResult.paynowPollUrl': response.pollUrl,
    })

    return NextResponse.json({ success: true, redirectUrl: response.redirectUrl })
  } catch (err: any) {
    console.error('Paynow error:', err)
    return NextResponse.json(
      { error: err.message || 'Server error' },
      { status: 500 }
    )
  }
}