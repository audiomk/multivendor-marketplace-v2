/* eslint-disable @typescript-eslint/no-explicit-any */
'use server'

import { Types } from 'mongoose'
import { notifyPriceDrop } from '../price-drop'
import { VendorProductSchema } from '../validator'
import { connectToDatabase } from '@/lib/db'
import Product from '@/lib/db/models/product.model'
import Order from '@/lib/db/models/order.model'
import User from '@/lib/db/models/user.model'
import Conversation from '@/lib/db/models/conversation.model'
import Dispute from '@/lib/db/models/dispute.model'
import mongoose from 'mongoose'
import { auth } from '@/auth'
import { revalidatePath } from 'next/cache'
import { formatError, toSlug } from '../utils'
import { notify, notifyAdmins, shortOrderId } from '../notify'
import { DEFAULT_COMMISSION, NO_BRAND, PUBLIC_VENDOR_FIELDS, ZIM_CITIES } from '../constants'
import { createHash, randomInt, timingSafeEqual } from 'crypto'
import { isWhatsAppApiConfigured, sendWhatsAppOtp } from '../whatsapp'

async function requireSession() {
  const session = await auth()
  if (!session?.user) throw new Error('Not logged in')
  return { session, userId: (session.user as any).id as string }
}

async function requireApprovedVendor() {
  const { session, userId } = await requireSession()
  await connectToDatabase()
  const dbUser = await User.findById(userId)
    .select('role vendorProfile')
    .lean() as any
  const isVendor = dbUser?.role === 'vendor'
  const isAdmin  = dbUser?.role === 'Admin' || dbUser?.role === 'admin'
  if (!isVendor && !isAdmin) {
    throw new Error('Unauthorized — vendor role required')
  }
  if (!dbUser?.vendorProfile?.isApproved) {
    throw new Error('Your vendor account is pending approval')
  }
  return { session, userId, dbUser }
}

export async function applyToBeVendor({
  storeName,
  storeSlug,
  bio,
}: {
  storeName: string
  storeSlug: string
  bio: string
}) {
  try {
    const { userId } = await requireSession()
    await connectToDatabase()

    const slugTaken = await User.findOne({
      'vendorProfile.storeSlug': storeSlug,
      _id: { $ne: userId },
    })
    if (slugTaken) throw new Error('That store URL is already taken')

    const dbUser = await User.findById(userId).select('role vendorProfile').lean() as any
    if (dbUser?.vendorProfile?.storeName) {
      throw new Error('You already have a vendor account')
    }

    const updateData: any = {
      vendorProfile: {
        storeName,
        storeSlug,
        bio,
        // Vendors can start selling immediately — isApproved is now a
        // suspend/reinstate switch for admins, not an application gate.
        // Buyer trust instead comes from the separate `verification` badge
        // (ID/tax/selfie review), which stays admin-gated.
        isApproved: true,
        commission: DEFAULT_COMMISSION,
      },
    }

    if (dbUser?.role === 'User') {
      updateData.role = 'vendor'
    }

    await User.findByIdAndUpdate(userId, updateData)
    await notifyAdmins({
      type: 'new_vendor',
      title: `New vendor: ${storeName}`,
      body: 'A new store just opened. Take a look and verify their WhatsApp number when they add one.',
      link: '/admin/vendors',
      dedupeKey: `new-vendor:${userId}`,
    })
    return { success: true, message: 'Application submitted' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// Vendors submit their own WhatsApp number here; changing it always resets
// whatsappVerified to false so a swapped number can't inherit the old
// number's verified badge until an admin confirms it again.
export async function updateVendorWhatsApp(whatsappNumber: string) {
  try {
    const { userId } = await requireSession()
    const digits = whatsappNumber.replace(/\D/g, '')
    if (digits.length < 9) {
      throw new Error('Enter a valid WhatsApp number')
    }
    await connectToDatabase()
    await User.findByIdAndUpdate(userId, {
      'vendorProfile.whatsappNumber': whatsappNumber.trim(),
      'vendorProfile.whatsappVerified': false,
      whatsappOtp: null,
    })
    revalidatePath('/vendor/settings')
    return { success: true, message: 'WhatsApp number saved — pending verification' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// City and the public WhatsApp button, both shown on the seller's listings.
export async function updateVendorListingSettings({
  city,
  showWhatsApp,
}: {
  city: string
  showWhatsApp: boolean
}) {
  try {
    const { userId } = await requireApprovedVendor()
    if (city && !ZIM_CITIES.includes(city)) throw new Error('Pick a city from the list')
    await User.findByIdAndUpdate(userId, {
      'vendorProfile.city': city,
      'vendorProfile.showWhatsApp': showWhatsApp === true,
    })
    revalidatePath('/vendor/settings')
    return { success: true, message: 'Saved' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// ---- WhatsApp verification by one-time code ----
// The vendor taps "Send code", gets a 6-digit code on WhatsApp and types it
// back. Receiving it proves the number is theirs and on WhatsApp — no admin
// step. Falls back to manual admin verification until Meta is set up.

const OTP_TTL_MS = 10 * 60 * 1000
const OTP_COOLDOWN_MS = 60 * 1000
const OTP_MAX_SENDS_PER_HOUR = 5
const OTP_MAX_ATTEMPTS = 5

function hashOtp(userId: string, code: string) {
  return createHash('sha256')
    .update(`${process.env.AUTH_SECRET || ''}:${userId}:${code}`)
    .digest('hex')
}

export async function sendWhatsAppVerificationCode() {
  try {
    const { userId } = await requireSession()
    if (!isWhatsAppApiConfigured()) {
      throw new Error('Automatic verification isn’t switched on yet — we’ll verify your number manually.')
    }
    await connectToDatabase()
    const user = (await User.findById(userId)
      .select('+whatsappOtp vendorProfile')
      .lean()) as any
    const number = user?.vendorProfile?.whatsappNumber
    if (!number) throw new Error('Save your WhatsApp number first')
    if (user.vendorProfile?.whatsappVerified) throw new Error('This number is already verified')

    const now = Date.now()
    const prev = user.whatsappOtp
    if (prev?.sentAt && now - new Date(prev.sentAt).getTime() < OTP_COOLDOWN_MS) {
      throw new Error('Please wait a minute before asking for another code')
    }
    const windowStart = prev?.windowStart && now - new Date(prev.windowStart).getTime() < 60 * 60 * 1000
      ? new Date(prev.windowStart)
      : new Date(now)
    const sendsInWindow = windowStart.getTime() === now ? 0 : prev?.sendsInWindow || 0
    if (sendsInWindow >= OTP_MAX_SENDS_PER_HOUR) {
      throw new Error('Too many codes requested — try again in an hour')
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const sent = await sendWhatsAppOtp({ toPhone: number, code })
    if (!sent.success) throw new Error(sent.message)

    await User.updateOne({ _id: userId }, {
      $set: {
        whatsappOtp: {
          codeHash: hashOtp(userId, code),
          number,
          expiresAt: new Date(now + OTP_TTL_MS),
          attempts: 0,
          sentAt: new Date(now),
          sendsInWindow: sendsInWindow + 1,
          windowStart,
        },
      },
    })
    return { success: true, message: 'Code sent — check your WhatsApp' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function confirmWhatsAppVerificationCode(code: string) {
  try {
    const { userId } = await requireSession()
    const clean = String(code || '').replace(/\D/g, '')
    if (clean.length !== 6) throw new Error('Enter the 6-digit code')
    await connectToDatabase()
    const user = (await User.findById(userId)
      .select('+whatsappOtp vendorProfile')
      .lean()) as any
    const otp = user?.whatsappOtp
    if (!otp?.codeHash) throw new Error('Tap "Send code" first')
    if (new Date(otp.expiresAt).getTime() < Date.now()) {
      throw new Error('That code has expired — send a new one')
    }
    if ((otp.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      throw new Error('Too many wrong tries — send a new code')
    }
    // The number must not have changed since the code was sent.
    if (otp.number !== user.vendorProfile?.whatsappNumber) {
      throw new Error('Your number changed — send a new code')
    }

    const a = Buffer.from(hashOtp(userId, clean))
    const b = Buffer.from(otp.codeHash)
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      await User.updateOne({ _id: userId }, { $inc: { 'whatsappOtp.attempts': 1 } })
      const left = OTP_MAX_ATTEMPTS - (otp.attempts || 0) - 1
      throw new Error(left > 0 ? `Wrong code — ${left} tries left` : 'Wrong code — send a new one')
    }

    await User.updateOne({ _id: userId }, {
      $set: { 'vendorProfile.whatsappVerified': true, whatsappOtp: null },
    })
    await notify({
      userId,
      type: 'whatsapp_verified',
      title: 'Your WhatsApp number is verified',
      body: 'Buyers can now tap to WhatsApp you from their orders, and you\'ll get order alerts there.',
      link: '/vendor/settings',
    })
    revalidatePath('/vendor/settings')
    return { success: true, message: 'WhatsApp number verified ✓' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getVendorStats() {
  try {
    const { userId } = await requireSession()
    await connectToDatabase()

    const [productCount, orders] = await Promise.all([
      Product.countDocuments({ vendorId: userId, isPublished: true }),
      Order.find({ 'vendorOrders.vendorId': userId }).lean(),
    ])

    let totalRevenue  = 0
    let totalOrders   = 0
    let pendingOrders = 0

    for (const order of orders) {
      for (const vo of (order as any).vendorOrders) {
        if (vo.vendorId?.toString() === userId) {
          totalRevenue += vo.vendorPayout || 0
          totalOrders++
          if (vo.status === 'pending') pendingOrders++
        }
      }
    }

    return {
      success: true,
      data: { productCount, totalRevenue, totalOrders, pendingOrders },
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// Counts for the red badges on the vendor tabs (like WhatsApp's unread
// counter): unread buyer messages, new orders not yet actioned, and
// disputes still awaiting an outcome. Cheap queries — polled by the nav.
export async function getVendorBadgeCounts() {
  try {
    const { userId } = await requireSession()
    await connectToDatabase()
    const vendorObjectId = new mongoose.Types.ObjectId(userId)
    const [msgAgg, orderAgg, disputes] = await Promise.all([
      Conversation.aggregate([
        { $match: { vendorId: vendorObjectId } },
        { $unwind: '$messages' },
        { $match: { 'messages.senderRole': 'buyer', 'messages.readAt': { $exists: false } } },
        { $count: 'n' },
      ]),
      Order.aggregate([
        { $match: { 'vendorOrders.vendorId': vendorObjectId } },
        { $unwind: '$vendorOrders' },
        { $match: { 'vendorOrders.vendorId': vendorObjectId, 'vendorOrders.status': 'pending' } },
        { $count: 'n' },
      ]),
      Dispute.countDocuments({ vendorId: userId, status: { $in: ['open', 'under_review'] } }),
    ])
    return {
      messages: msgAgg[0]?.n ?? 0,
      orders: orderAgg[0]?.n ?? 0,
      disputes,
    }
  } catch {
    return { messages: 0, orders: 0, disputes: 0 }
  }
}

export async function getVendorProducts({
  page  = 1,
  limit = 10,
}: {
  page?:  number
  limit?: number
}) {
  try {
    const { userId } = await requireSession()
    await connectToDatabase()

    const products = await Product.find({ vendorId: userId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()

    const total = await Product.countDocuments({ vendorId: userId })

    return {
      success: true,
      data: {
        products:   JSON.parse(JSON.stringify(products)),
        totalPages: Math.ceil(total / limit),
        total,
      },
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function createVendorProduct(data: any) {
  try {
    const { userId } = await requireApprovedVendor()

    let slug = data.name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
    const existing = await Product.findOne({ slug })
    if (existing) slug = `${slug}-${Date.now()}`

    const fields = VendorProductSchema.parse({ ...data, slug })
    await Product.create({ ...fields, tags: [], vendorId: userId, isPublished: true })
    revalidatePath('/vendor/products')
    return { success: true, message: 'Product created' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export type QuickProduct = {
  key: string
  name: string
  price: number
  countInStock: number
  image: string
  category: string
  condition: '' | 'new' | 'used'
  sizes: string[]
}

// The quick upload: a photo, a name and a price are enough; the rest is filled
// in. Reports which items saved, so the seller can fix only the others.
export async function createVendorProductsBulk(items: QuickProduct[]) {
  try {
    const { userId } = await requireApprovedVendor()
    if (!Array.isArray(items) || items.length === 0) throw new Error('Nothing to publish')
    if (items.length > 50) throw new Error('Publish up to 50 items at a time')

    const saved: string[] = []
    const failed: { key: string; message: string }[] = []
    for (const item of items) {
      try {
        const name = String(item.name ?? '').trim()
        const price = Math.round(Number(item.price) * 100) / 100
        if (!(price > 0)) throw new Error('Add a price')

        const base = toSlug(name) || 'item'
        const taken = await Product.exists({ slug: base })
        const slug = taken ? `${base}-${new Types.ObjectId().toString().slice(-6)}` : base

        const fields = VendorProductSchema.parse({
          name,
          slug,
          category: String(item.category ?? '').trim(),
          images: [item.image].filter((url) => /^https:\/\//.test(String(url))),
          brand: NO_BRAND,
          description: name,
          price,
          listPrice: 0,
          countInStock: item.countInStock,
          isPublished: true,
          sizes: item.sizes,
          colors: [],
          condition: item.condition,
        })
        await Product.create({ ...fields, tags: [], vendorId: userId })
        saved.push(item.key)
      } catch (error) {
        failed.push({ key: item.key, message: formatError(error) })
      }
    }
    revalidatePath('/vendor/products')
    return { success: true, message: `${saved.length} published`, saved, failed }
  } catch (error) {
    return { success: false, message: formatError(error), saved: [], failed: [] }
  }
}

export async function updateVendorProduct(id: string, data: any) {
  try {
    const { userId } = await requireApprovedVendor()
    const fields = VendorProductSchema.parse(data)
    // Returns the product as it was before this change.
    const before = await Product.findOneAndUpdate({ _id: id, vendorId: userId }, fields)
    if (!before) throw new Error('Product not found')
    if (fields.isPublished) {
      await notifyPriceDrop({
        productId: id,
        name: fields.name,
        slug: fields.slug,
        oldPrice: before.price,
        newPrice: fields.price,
        sellerId: userId,
      })
    }
    revalidatePath('/vendor/products')
    return { success: true, message: 'Product updated' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function deleteVendorProduct(id: string) {
  try {
    const { userId } = await requireApprovedVendor()
    await Product.findOneAndUpdate({ _id: id, vendorId: userId }, { isPublished: false })
    revalidatePath('/vendor/products')
    return { success: true, message: 'Product removed' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getVendorOrders({
  page  = 1,
  limit = 10,
}: {
  page?:  number
  limit?: number
}) {
  try {
    const { userId } = await requireSession()
    await connectToDatabase()

    const orders = await Order.find({ 'vendorOrders.vendorId': userId })
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()

    const total = await Order.countDocuments({ 'vendorOrders.vendorId': userId })

    return {
      success: true,
      data: {
        orders:     JSON.parse(JSON.stringify(orders)),
        totalPages: Math.ceil(total / limit),
        total,
      },
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

const VENDOR_ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered']

async function notifyVendorOrderStatus(orderId: string, vendorId: string, status: string) {
  if (status === 'pending') return
  const order = (await Order.findById(orderId).select('user').lean()) as any
  const vendor = (await User.findById(vendorId).select('name vendorProfile').lean()) as any
  if (!order) return
  const store = vendor?.vendorProfile?.storeName || vendor?.name || 'The seller'
  const num = shortOrderId(orderId)
  const msg: Record<string, { title: string; body: string; email?: boolean }> = {
    processing: { title: `${store} is preparing your order #${num}`, body: "We'll tell you when it's on its way." },
    shipped: { title: `Your order #${num} from ${store} is on its way`, body: 'Keep your phone nearby for the delivery.', email: true },
    delivered: { title: `Order #${num} from ${store} delivered`, body: 'Enjoy! Tap to leave a review — it helps other buyers.' },
  }
  const m = msg[status]
  if (!m) return
  await notify({
    userId: String(order.user),
    type: `order_${status}`,
    title: m.title,
    body: m.body,
    link: `/account/orders/${orderId}`,
    dedupeKey: `status:${orderId}:${vendorId}:${status}`,
    email: m.email ? { subject: m.title, buttonText: 'Track your order' } : false,
  })
  if (status === 'delivered') {
    await notifyAdmins({
      type: 'payout_owed',
      title: `Payout owed: ${store} delivered order #${num}`,
      body: 'Send the seller their payout, then mark it paid.',
      link: '/admin/vendors/payouts',
      dedupeKey: `payout-owed:${orderId}:${vendorId}`,
    })
  }
}

// The vendor is taken from the logged-in session, never from the caller:
// a client-supplied vendorId would let any vendor change anyone's orders.
// (The vendorId argument is kept only so existing callers don't break.)
export async function updateVendorOrderStatus(orderId: string, _vendorId: string, status: string) {
  try {
    const { userId } = await requireApprovedVendor()
    if (!VENDOR_ORDER_STATUSES.includes(status)) throw new Error('Invalid status')
    await connectToDatabase()
    const res = await Order.updateOne(
      { _id: orderId, 'vendorOrders.vendorId': userId },
      { $set: { 'vendorOrders.$.status': status } }
    )
    if (res.matchedCount === 0) throw new Error('Order not found')
    await notifyVendorOrderStatus(orderId, userId, status)
    revalidatePath('/vendor/orders')
    return { success: true, message: 'Status updated' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getVendorStore(slug: string, query?: string, category?: string) {
  try {
    await connectToDatabase()

    const vendor = await User.findOne({
      'vendorProfile.storeSlug':  slug,
      'vendorProfile.isApproved': true,
    })
      .select(`${PUBLIC_VENDOR_FIELDS} vendorProfile.bio`)
      .lean()

    if (!vendor) throw new Error('Store not found')

    const filter: any = { vendorId: (vendor as any)._id, isPublished: true }
    if (query)    filter.name     = { $regex: query, $options: 'i' }
    if (category) filter.category = category

    const products      = await Product.find(filter).sort({ createdAt: -1 }).lean()
    const allCategories = await Product.find({
      vendorId: (vendor as any)._id, isPublished: true,
    }).distinct('category')

    return {
      success: true,
      data: {
        vendor:     JSON.parse(JSON.stringify(vendor)),
        products:   JSON.parse(JSON.stringify(products)),
        categories: allCategories,
      },
    }
  } catch (error) {
    return { success: false, message: formatError(error), data: null }
  }
}

export async function getVendorInfoForProducts(productIds: string[]) {
  try {
    await connectToDatabase()

    const products = await Product.find({ _id: { $in: productIds } })
      .populate('vendorId', PUBLIC_VENDOR_FIELDS)
      .select('_id vendorId')
      .lean() as any[]

    const map: Record<string, { storeName: string; storeSlug: string; isVerified: boolean }> = {}

    for (const product of products) {
      if (product.vendorId?.vendorProfile) {
        map[product._id.toString()] = {
          storeName:  product.vendorId.vendorProfile.storeName,
          storeSlug:  product.vendorId.vendorProfile.storeSlug,
          isVerified: product.vendorId.verification?.isVerified || false,
        }
      }
    }

    return { success: true, data: map }
  } catch (error) {
    return { success: false, data: {} }
  }
}

export async function permanentlyDeleteVendorProduct(id: string) {
  try {
    const { userId } = await requireApprovedVendor()
    await Product.findOneAndDelete({ _id: id, vendorId: userId })
    revalidatePath('/vendor/products')
    return { success: true, message: 'Product permanently deleted' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}