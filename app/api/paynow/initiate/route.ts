import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'
import { createPaynowInstance, formatPaynowPhone } from '@/lib/paynow'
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

    const { orderId, phone, method } = await req.json()
    // method: 'web' | 'ecocash' | 'onemoney'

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

    // Add order items
    for (const item of order.items) {
      payment.add(item.name, item.price * item.quantity)
    }

    // Add shipping
    if (order.shippingPrice > 0) {
      payment.add('Shipping', order.shippingPrice)
    }

    let response

    if (method === 'web') {
      // Web checkout — redirect to Paynow
      response = await paynow.send(payment)
    } else {
      // Mobile checkout — EcoCash or OneMoney
      const mobileMethod = method === 'onemoney' ? 'onemoney' : 'ecocash'
      const formattedPhone = formatPaynowPhone(phone)
      console.log('Paynow mobile payment:', { formattedPhone, mobileMethod })
      response = await paynow.sendMobile(payment, formattedPhone, mobileMethod)
    }

    if (!response.success) {
      return NextResponse.json(
        { error: response.error || 'Payment initiation failed' },
        { status: 400 }
      )
    }

    // Save poll URL to order for status checking
    await Order.findByIdAndUpdate(orderId, {
      'paymentResult.id':     `paynow-${orderId}`,
      'paymentResult.status': 'PAYNOW_PENDING',
      'paymentResult.paynowPollUrl': response.pollUrl,
    })

    return NextResponse.json({
      success:      true,
      redirectUrl:  response.redirectUrl  || null,
      pollUrl:      response.pollUrl       || null,
      instructions: (response as any).instructions || null,
      method,
    })
  } catch (err: any) {
    console.error('Paynow error:', err)
    return NextResponse.json(
      { error: err.message || 'Server error' },
      { status: 500 }
    )
  }
}