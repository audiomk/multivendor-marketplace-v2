'use server'

import { SELLER_NAME_FIELDS, TAX_RATE } from '../constants'
import { trimOrderForViewer } from '../order-privacy'
import { expectedDeliveryDateFor, isDeliveryOptionAvailable, pickDeliveryIndex } from '../delivery'
import { Cart, IOrderList, OrderItem, ShippingAddress } from '@/types'
import { formatError, round2 } from '../utils'
import { hydrateCartItems } from '../cart-server'
import { connectToDatabase } from '../db'
import { splitOrderByVendor } from './payment.actions'
import { auth } from '@/auth'
import { OrderInputSchema } from '../validator'
import Order, { IOrder } from '../db/models/order.model'
import { revalidatePath } from 'next/cache'
import { sendAskReviewOrderItems, sendPurchaseReceipt } from '@/emails'
import { paypal } from '../paypal'
import { DateRange } from 'react-day-picker'
import Product from '../db/models/product.model'
import User from '../db/models/user.model'
import mongoose from 'mongoose'
import { deductStockForOrder, restoreStockForOrder } from '../stock'
import { handleOrderPaid } from '../order-paid'
import { notify, shortOrderId } from '../notify'
import { getSetting } from './setting.actions'
import { checkAdmin } from './auth-guards'

// CREATE
export const createOrder = async (clientSideCart: Cart) => {
  try {
    await connectToDatabase()
    const session = await auth()
    if (!session) throw new Error('User not authenticated')
    // recalculate price and delivery date on the server
    const createdOrder = await createOrderFromCart(
      clientSideCart,
      session.user.id!
    )
    // Cash On Delivery has no payment step, so reserve the stock, hand the
    // order to the sellers and email the buyer now. (Online methods do all
    // three once payment lands.)
    if (createdOrder.paymentMethod === 'Cash On Delivery') {
      try {
        await deductStockForOrder(createdOrder._id.toString(), { strict: true })
      } catch (e) {
        // Sold out between cart and checkout: don't leave a phantom order.
        await Order.deleteOne({ _id: createdOrder._id })
        throw e
      }
      try {
        await splitOrderByVendor(createdOrder._id.toString())
        const full = await Order.findById(createdOrder._id).populate('user', 'name email')
        if (full && (full.user as any)?.email) await sendPurchaseReceipt({ order: full })
        await notify({
          userId: session.user.id!,
          type: 'order_placed',
          title: `Order #${shortOrderId(createdOrder._id)} placed`,
          body: 'Pay with cash when it arrives. We\'ll let you know as the seller updates it.',
          link: `/account/orders/${createdOrder._id}`,
          dedupeKey: `placed:${createdOrder._id}`,
        })
      } catch (e) {
        console.error('COD post-order steps failed:', e)
      }
    }
    return {
      success: true,
      message: 'Order placed successfully',
      data: { orderId: createdOrder._id.toString() },
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}
export const createOrderFromCart = async (
  clientSideCart: Cart,
  userId: string
) => {
  // Never trust prices from the browser: rebuild every line from the
  // database (current price, name, stock) and recompute all totals here.
  // (This used to spread an un-awaited Promise, so client-supplied prices
  // and totals went straight into the order.)
  const requested = (clientSideCart.items ?? []).map((i) => ({
    product: i.product,
    quantity: Math.floor(Number(i.quantity)),
    color: i.color,
    size: i.size,
  }))
  if (requested.some((r) => !(r.quantity >= 1))) throw new Error('Invalid quantity')
  const items = await hydrateCartItems(requested)
  if (items.length !== requested.length) {
    throw new Error('Some items in your cart are no longer available. Please review your cart.')
  }
  for (const it of items) {
    const wanted = requested.find(
      (r) => r.product === it.product && r.color === it.color && r.size === it.size
    )
    if (wanted && wanted.quantity > it.countInStock) {
      throw new Error(`Only ${it.countInStock} of "${it.name}" left in stock`)
    }
  }
  // hydrateCartItems caps quantity at stock; restore the requested quantity
  // (validated above) and keep the buyer's chosen line ids.
  const finalItems = items.map((it, idx) => ({
    ...it,
    quantity: requested[idx].quantity,
    clientId: clientSideCart.items[idx].clientId || it.clientId,
  }))

  // Say so rather than silently switching (and re-pricing) a same-day order.
  const { availableDeliveryDates } = await getSetting()
  const asked = availableDeliveryDates[clientSideCart.deliveryDateIndex ?? -1]
  if (asked && !isDeliveryOptionAvailable(asked.daysToDeliver)) {
    throw new Error('Same-day delivery closes at 1pm on weekdays. Please choose another delivery option.')
  }

  const totals = await calcDeliveryDateAndPrice({
    items: finalItems,
    shippingAddress: clientSideCart.shippingAddress,
    deliveryDateIndex: clientSideCart.deliveryDateIndex,
  })
  const deliveryDate = totals.availableDeliveryDates[totals.deliveryDateIndex]
  const expectedDeliveryDate = expectedDeliveryDateFor(deliveryDate?.daysToDeliver ?? 1)

  const order = OrderInputSchema.parse({
    user: userId,
    items: finalItems,
    shippingAddress: clientSideCart.shippingAddress,
    paymentMethod: clientSideCart.paymentMethod,
    itemsPrice: totals.itemsPrice,
    shippingPrice: totals.shippingPrice,
    taxPrice: totals.taxPrice,
    totalPrice: totals.totalPrice,
    expectedDeliveryDate,
  })
  return await Order.create(order)
}

export async function updateOrderToPaid(orderId: string) {
  try {
    await checkAdmin()
    await connectToDatabase()
    const order = await Order.findById(orderId).populate<{
      user: { email: string; name: string }
    }>('user', 'name email')
    if (!order) throw new Error('Order not found')
    if (order.isPaid) throw new Error('Order is already paid')
    order.isPaid = true
    order.paidAt = new Date()
    await order.save()
    // Stock, seller hand-off, receipt and notifications.
    await handleOrderPaid(order._id.toString())
    revalidatePath(`/account/orders/${orderId}`)
    return { success: true, message: 'Order paid successfully' }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}
export async function deliverOrder(orderId: string) {
  try {
    await checkAdmin()
    await connectToDatabase()
    const order = await Order.findById(orderId).populate<{
      user: { email: string; name: string }
    }>('user', 'name email')
    if (!order) throw new Error('Order not found')
    if (!order.isPaid) throw new Error('Order is not paid')
    order.isDelivered = true
    order.deliveredAt = new Date()
    await order.save()
    if (order.user.email) await sendAskReviewOrderItems({ order })
    await notify({
      userId: String((order.user as any)._id),
      type: 'order_delivered',
      title: `Order #${shortOrderId(order._id)} delivered`,
      body: 'Enjoy! Tap to leave a review — it helps other buyers.',
      link: `/account/orders/${orderId}`,
      dedupeKey: `delivered:${orderId}`,
    })
    revalidatePath(`/account/orders/${orderId}`)
    return { success: true, message: 'Order delivered successfully' }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}

// DELETE
export async function deleteOrder(id: string) {
  try {
    await checkAdmin()
    await connectToDatabase()
    // Give the items back to stock if they were taken and never delivered.
    await restoreStockForOrder(id)
    const res = await Order.findByIdAndDelete(id)
    if (!res) throw new Error('Order not found')
    revalidatePath('/admin/orders')
    return {
      success: true,
      message: 'Order deleted successfully',
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// GET ALL ORDERS

export async function getAllOrders({
  limit,
  page,
}: {
  limit?: number
  page: number
}) {
  await checkAdmin()
  const {
    common: { pageSize },
  } = await getSetting()
  limit = limit || pageSize
  await connectToDatabase()
  const skipAmount = (Number(page) - 1) * limit
  const orders = await Order.find()
    .populate('user', 'name')
    .sort({ createdAt: 'desc' })
    .skip(skipAmount)
    .limit(limit)
  const ordersCount = await Order.countDocuments()
  return {
    data: JSON.parse(JSON.stringify(orders)) as IOrderList[],
    totalPages: Math.ceil(ordersCount / limit),
  }
}
// Orders where a buyer has submitted an EcoCash reference but an admin
// hasn't confirmed it yet — these need a human to check the merchant
// portal, so the admin list surfaces them.
export async function countPendingEcoCash() {
  await checkAdmin()
  await connectToDatabase()
  return Order.countDocuments({
    isPaid: false,
    paymentMethod: 'EcoCash',
    'paymentResult.status': 'ECOCASH_PENDING',
  })
}

export async function getMyOrders({
  limit,
  page,
}: {
  limit?: number
  page: number
}) {
  const {
    common: { pageSize },
  } = await getSetting()
  limit = limit || pageSize
  await connectToDatabase()
  const session = await auth()
  if (!session) {
    throw new Error('User is not authenticated')
  }
  const skipAmount = (Number(page) - 1) * limit
  const orders = await Order.find({
    user: session?.user?.id,
  })
    .sort({ createdAt: 'desc' })
    .skip(skipAmount)
    .limit(limit)
  const ordersCount = await Order.countDocuments({ user: session?.user?.id })

  return {
    data: JSON.parse(JSON.stringify(orders)),
    totalPages: Math.ceil(ordersCount / limit),
  }
}
// Only the buyer, a vendor on the order, or an admin may read an order.
// Everyone else gets null (callers show a 404), so a leaked or guessed order
// id exposes nothing — orders contain addresses and phone numbers.
export async function getOrderById(orderId: string): Promise<IOrder | null> {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId || !mongoose.isValidObjectId(orderId)) return null
  await connectToDatabase()
  const order = await Order.findById(orderId)
    .populate('vendorOrders.vendorId', `${SELLER_NAME_FIELDS} vendorProfile.whatsappNumber vendorProfile.whatsappVerified`)
  if (!order) return null
  const role = session?.user?.role
  const isAdmin = role === 'Admin' || role === 'admin'
  const isBuyer = String(order.user) === userId
  const isVendor = (order.vendorOrders ?? []).some(
    (vo: any) => String(vo.vendorId?._id ?? vo.vendorId) === userId
  )
  if (!isAdmin && !isBuyer && !isVendor) return null
  return trimOrderForViewer(JSON.parse(JSON.stringify(order)), { userId, isAdmin })
}

// PayPal actions: caller must own the order (or be admin).
async function requireOrderOwner(orderId: string) {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) throw new Error('Please sign in')
  const order = await Order.findById(orderId)
  if (!order) throw new Error('Order not found')
  const role = session?.user?.role
  const isAdmin = role === 'Admin' || role === 'admin'
  if (!isAdmin && String(order.user) !== userId) throw new Error('Unauthorized')
  return order
}

export async function createPayPalOrder(orderId: string) {
  await connectToDatabase()
  try {
    const order = await requireOrderOwner(orderId)
    if (order) {
      const paypalOrder = await paypal.createOrder(order.totalPrice)
      order.paymentResult = {
        id: paypalOrder.id,
        email_address: '',
        status: '',
        pricePaid: '0',
      }
      await order.save()
      return {
        success: true,
        message: 'PayPal order created successfully',
        data: paypalOrder.id,
      }
    } else {
      throw new Error('Order not found')
    }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}

export async function approvePayPalOrder(
  orderId: string,
  data: { orderID: string }
) {
  await connectToDatabase()
  try {
    await requireOrderOwner(orderId)
    const order = await Order.findById(orderId).populate('user', 'email')
    if (!order) throw new Error('Order not found')

    const captureData = await paypal.capturePayment(data.orderID)
    if (
      !captureData ||
      captureData.id !== order.paymentResult?.id ||
      captureData.status !== 'COMPLETED'
    )
      throw new Error('Error in paypal payment')
    order.isPaid = true
    order.paidAt = new Date()
    order.paymentResult = {
      id: captureData.id,
      status: captureData.status,
      email_address: captureData.payer.email_address,
      pricePaid:
        captureData.purchase_units[0]?.payments?.captures[0]?.amount?.value,
    }
    await order.save()
    // Stock, seller hand-off, receipt and notifications.
    await handleOrderPaid(orderId)
    revalidatePath(`/account/orders/${orderId}`)
    return {
      success: true,
      message: 'Your order has been successfully paid by PayPal',
    }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}

export const calcDeliveryDateAndPrice = async ({
  items,
  shippingAddress,
  deliveryDateIndex,
}: {
  deliveryDateIndex?: number
  items: OrderItem[]
  shippingAddress?: ShippingAddress
}) => {
  const { availableDeliveryDates } = await getSetting()
  const itemsPrice = round2(
    items.reduce((acc, item) => acc + item.price * item.quantity, 0)
  )

  const chosenIndex = pickDeliveryIndex(availableDeliveryDates, deliveryDateIndex)
  const deliveryDate = availableDeliveryDates[chosenIndex]
  const shippingPrice =
    !shippingAddress || !deliveryDate
      ? undefined
      : deliveryDate.freeShippingMinPrice > 0 &&
          itemsPrice >= deliveryDate.freeShippingMinPrice
        ? 0
        : deliveryDate.shippingPrice

  const taxPrice = !shippingAddress ? undefined : round2(itemsPrice * TAX_RATE)
  const totalPrice = round2(
    itemsPrice +
      (shippingPrice ? round2(shippingPrice) : 0) +
      (taxPrice ? round2(taxPrice) : 0)
  )
  return {
    availableDeliveryDates,
    deliveryDateIndex: chosenIndex,
    itemsPrice,
    shippingPrice,
    taxPrice,
    totalPrice,
  }
}

// GET ORDERS BY USER
export async function getOrderSummary(date: DateRange) {
  await connectToDatabase()

  const ordersCount = await Order.countDocuments({
    createdAt: {
      $gte: date.from,
      $lte: date.to,
    },
  })
  const productsCount = await Product.countDocuments({
    createdAt: {
      $gte: date.from,
      $lte: date.to,
    },
  })
  const usersCount = await User.countDocuments({
    createdAt: {
      $gte: date.from,
      $lte: date.to,
    },
  })

  const totalSalesResult = await Order.aggregate([
    {
      $match: {
        createdAt: {
          $gte: date.from,
          $lte: date.to,
        },
      },
    },
    {
      $group: {
        _id: null,
        sales: { $sum: '$totalPrice' },
      },
    },
    { $project: { totalSales: { $ifNull: ['$sales', 0] } } },
  ])
  const totalSales = totalSalesResult[0] ? totalSalesResult[0].totalSales : 0

  const today = new Date()
  const sixMonthEarlierDate = new Date(
    today.getFullYear(),
    today.getMonth() - 5,
    1
  )
  const monthlySales = await Order.aggregate([
    {
      $match: {
        createdAt: {
          $gte: sixMonthEarlierDate,
        },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
        totalSales: { $sum: '$totalPrice' },
      },
    },
    {
      $project: {
        _id: 0,
        label: '$_id',
        value: '$totalSales',
      },
    },

    { $sort: { label: -1 } },
  ])
  const topSalesCategories = await getTopSalesCategories(date)
  const topSalesProducts = await getTopSalesProducts(date)

  const {
    common: { pageSize },
  } = await getSetting()
  const limit = pageSize
  const latestOrders = await Order.find()
    .populate('user', 'name')
    .sort({ createdAt: 'desc' })
    .limit(limit)
  // Vendor stats
  const totalVendors   = await User.countDocuments({
    role: 'vendor',
    'vendorProfile.isApproved': true,
  })
  const pendingVendors = await User.countDocuments({
    role: 'vendor',
    'vendorProfile.isApproved': false,
  })

  // Commission earned from paid orders
  const allPaidOrders = await Order.find({ isPaid: true }).lean() as any[]
  const totalCommission = allPaidOrders.reduce((sum, order) => {
    return sum + ((order.vendorOrders || []).reduce(
      (s: number, vo: any) => s + (vo.commission || 0), 0
    ))
  }, 0)

  // Top vendors by revenue
  const vendorRevenueMap: Record<string, {
    name: string
    storeName: string
    revenue: number
    orders: number
  }> = {}

  for (const order of allPaidOrders) {
    for (const vo of (order.vendorOrders || [])) {
      const vid = vo.vendorId?.toString()
      if (!vid) continue
      if (!vendorRevenueMap[vid]) {
        vendorRevenueMap[vid] = {
          name: '',
          storeName: '',
          revenue: 0,
          orders: 0,
        }
      }
      vendorRevenueMap[vid].revenue += vo.vendorPayout || 0
      vendorRevenueMap[vid].orders++
    }
  }

  // Populate vendor names
  const vendorIds  = Object.keys(vendorRevenueMap)
  const vendorDocs = await User.find({ _id: { $in: vendorIds } })
    .select('name vendorProfile')
    .lean() as any[]

  for (const v of vendorDocs) {
    const vid = v._id.toString()
    if (vendorRevenueMap[vid]) {
      vendorRevenueMap[vid].name      = v.name
      vendorRevenueMap[vid].storeName = v.vendorProfile?.storeName || v.name
    }
  }

  const topVendors = Object.entries(vendorRevenueMap)
    .map(([id, data]) => ({ id, ...data }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)

  return {
    ordersCount,
    productsCount,
    usersCount,
    totalSales,
    monthlySales:       JSON.parse(JSON.stringify(monthlySales)),
    salesChartData:     JSON.parse(JSON.stringify(await getSalesChartData(date))),
    topSalesCategories: JSON.parse(JSON.stringify(topSalesCategories)),
    topSalesProducts:   JSON.parse(JSON.stringify(topSalesProducts)),
    latestOrders:       JSON.parse(JSON.stringify(latestOrders)) as IOrderList[],
    // Multivendor stats
    totalVendors,
    pendingVendors,
    totalCommission,
    topVendors:         JSON.parse(JSON.stringify(topVendors)),
  }
}

async function getSalesChartData(date: DateRange) {
  const result = await Order.aggregate([
    {
      $match: {
        createdAt: {
          $gte: date.from,
          $lte: date.to,
        },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' },
        },
        totalSales: { $sum: '$totalPrice' },
      },
    },
    {
      $project: {
        _id: 0,
        date: {
          $concat: [
            { $toString: '$_id.year' },
            '/',
            { $toString: '$_id.month' },
            '/',
            { $toString: '$_id.day' },
          ],
        },
        totalSales: 1,
      },
    },
    { $sort: { date: 1 } },
  ])

  return result
}

async function getTopSalesProducts(date: DateRange) {
  const result = await Order.aggregate([
    {
      $match: {
        createdAt: {
          $gte: date.from,
          $lte: date.to,
        },
      },
    },
    // Step 1: Unwind orderItems array
    { $unwind: '$items' },

    // Step 2: Group by productId to calculate total sales per product
    {
      $group: {
        _id: {
          name: '$items.name',
          image: '$items.image',
          _id: '$items.product',
        },
        totalSales: {
          $sum: { $multiply: ['$items.quantity', '$items.price'] },
        }, // Assume quantity field in orderItems represents units sold
      },
    },
    {
      $sort: {
        totalSales: -1,
      },
    },
    { $limit: 6 },

    // Step 3: Replace productInfo array with product name and format the output
    {
      $project: {
        _id: 0,
        id: '$_id._id',
        label: '$_id.name',
        image: '$_id.image',
        value: '$totalSales',
      },
    },

    // Step 4: Sort by totalSales in descending order
    { $sort: { _id: 1 } },
  ])

  return result
}

async function getTopSalesCategories(date: DateRange, limit = 5) {
  const result = await Order.aggregate([
    {
      $match: {
        createdAt: {
          $gte: date.from,
          $lte: date.to,
        },
      },
    },
    // Step 1: Unwind orderItems array
    { $unwind: '$items' },
    // Step 2: Group by productId to calculate total sales per product
    {
      $group: {
        _id: '$items.category',
        totalSales: { $sum: '$items.quantity' }, // Assume quantity field in orderItems represents units sold
      },
    },
    // Step 3: Sort by totalSales in descending order
    { $sort: { totalSales: -1 } },
    // Step 4: Limit to top N products
    { $limit: limit },
  ])

  return result
}
