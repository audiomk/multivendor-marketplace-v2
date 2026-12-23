import { NextRequest, NextResponse } from 'next/server'
import { isValidObjectId } from 'mongoose'
import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'
import Product from '@/lib/db/models/product.model'
import User from '@/lib/db/models/user.model'
import { shortOrderId } from '@/lib/notify'
import { buildWhatsAppLink } from '@/lib/whatsapp'
import { PUBLIC_WHATSAPP_FILTER } from '@/lib/whatsapp-contact'

const notAvailable = () =>
  new NextResponse('WhatsApp is not available for this seller.', { status: 404 })

// Opens a chat with a seller: ?product=<id>, ?store=<slug>, or
// ?order=<id>&seller=<id> (the buyer of that order only).
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const productId = params.get('product')
  const storeSlug = params.get('store')
  const orderId = params.get('order')
  const site = process.env.NEXT_PUBLIC_SERVER_URL || req.nextUrl.origin

  await connectToDatabase()
  let sellerFilter: Record<string, unknown>
  let message: string

  if (productId && isValidObjectId(productId)) {
    const product = await Product.findOne({ _id: productId, isPublished: true })
      .select('name slug vendorId')
      .lean()
    if (!product?.vendorId) return notAvailable()
    sellerFilter = { _id: product.vendorId }
    message = `Hi, I'm interested in "${product.name}" on Indaba Cart: ${site}/product/${product.slug}`
  } else if (storeSlug) {
    sellerFilter = { 'vendorProfile.storeSlug': storeSlug }
    message = `Hi, I found your store on Indaba Cart: ${site}/store/${encodeURIComponent(storeSlug)}`
  } else if (orderId && isValidObjectId(orderId)) {
    const sellerId = params.get('seller')
    const session = await auth()
    if (!session?.user?.id || !sellerId || !isValidObjectId(sellerId)) return notAvailable()
    const order = await Order.exists({
      _id: orderId,
      user: session.user.id,
      'vendorOrders.vendorId': sellerId,
    })
    if (!order) return notAvailable()
    sellerFilter = { _id: sellerId }
    message = `Hi, I'm contacting you about my Indaba Cart order ${shortOrderId(orderId)}.`
  } else {
    return notAvailable()
  }

  const seller = await User.findOne({ ...sellerFilter, ...PUBLIC_WHATSAPP_FILTER })
    .select('vendorProfile.whatsappNumber')
    .lean()
  const number = seller?.vendorProfile?.whatsappNumber
  if (!number) return notAvailable()

  return NextResponse.redirect(buildWhatsAppLink(number, message), {
    headers: { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
  })
}
