import { NextResponse } from 'next/server'
import { SELLER_NAME_FIELDS } from '@/lib/constants'
import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import Dispute from '@/lib/db/models/dispute.model'
import Order from '@/lib/db/models/order.model'
import User from '@/lib/db/models/user.model'
import { notify, notifyAdmins, shortOrderId } from '@/lib/notify'

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { orderId, vendorId, reason, details } = await req.json()
    if (!reason?.trim() || !details?.trim()) {
      return NextResponse.json({ error: 'Reason and details are required' }, { status: 400 })
    }

    await connectToDatabase()

    // Verify buyer owns this order
    const order = await Order.findOne({
      _id:    orderId,
      user:   (session.user as any).id,
    })
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }
    // Verify vendorId is actually part of this order, not an arbitrary id
    const vendorInOrder = (order.vendorOrders || []).some(
      (vo: any) => vo.vendorId?.toString() === vendorId
    )
    if (!vendorInOrder) {
      return NextResponse.json({ error: 'That vendor is not part of this order' }, { status: 400 })
    }

    const existing = await Dispute.exists({
      orderId,
      vendorId,
      status: { $in: ['open', 'under_review'] },
    })
    if (existing) {
      return NextResponse.json(
        { error: 'You’ve already reported this — follow it under Your Account → Your Reports' },
        { status: 400 }
      )
    }

    const dispute = await Dispute.create({
      orderId,
      buyerId:  (session.user as any).id,
      vendorId,
      reason,
      details,
    })

    const num = shortOrderId(orderId)
    const vendor = (await User.findById(vendorId).select('name vendorProfile').lean()) as any
    const store = vendor?.vendorProfile?.storeName || vendor?.name || 'your store'
    const summary = `Reason: ${String(reason).slice(0, 100)}\n${String(details).slice(0, 300)}`
    await notify({
      userId: String(vendorId),
      type: 'dispute',
      title: `A buyer reported a problem with order #${num}`,
      body: `${summary}\nPlease reply to the buyer quickly — the Indaba Cart team will review it.`,
      link: '/vendor/disputes',
      dedupeKey: `dispute-opened:${dispute._id}`,
      email: { buttonText: 'View the report' },
      whatsapp: { template: 'new_dispute', params: [store, num] },
    })
    await notifyAdmins({
      type: 'dispute',
      title: `New problem report on order #${num} (${store})`,
      body: summary,
      link: '/admin/disputes',
      dedupeKey: `dispute-opened:${dispute._id}`,
      email: { buttonText: 'Review it' },
    })

    return NextResponse.json({ success: true, disputeId: dispute._id })
  } catch (err) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}

export async function GET(req: Request) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    await connectToDatabase()

    const { searchParams } = new URL(req.url)
    const role = (session.user as any).role
    const userId = (session.user as any).id

    let filter: any = {}
    if (role === 'Admin' || role === 'admin') {
      filter = {} // admin sees all
    } else if (role === 'vendor') {
      filter = { vendorId: userId }
    } else {
      filter = { buyerId: userId }
    }

    const disputes = await Dispute.find(filter)
      .populate('orderId',  '_id totalPrice')
      .populate('buyerId',  role === 'Admin' || role === 'admin' ? 'name email' : 'name')
      .populate('vendorId', SELLER_NAME_FIELDS)
      .sort({ createdAt: -1 })
      .lean()

    return NextResponse.json(disputes)
  } catch (err) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}