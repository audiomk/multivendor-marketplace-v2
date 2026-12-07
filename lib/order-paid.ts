// What happens once an order's payment is confirmed — shared by every
// payment path (admin "mark paid", PayPal, Paynow, EcoCash, Zimswitch) so
// they can't drift apart. Not a 'use server' file: callers do their own
// auth/verification first.
import Order from './db/models/order.model'
import { deductStockForOrder } from './stock'
import { splitOrderByVendor } from './actions/payment.actions'
import { notify, shortOrderId } from './notify'

export async function handleOrderPaid(orderId: string) {
  // No-op for Cash On Delivery orders — their stock left at checkout.
  await deductStockForOrder(orderId)
  // COD orders were already split at checkout (no-op then); online orders
  // are handed to the sellers (email + WhatsApp + bell) now.
  await splitOrderByVendor(orderId)

  try {
    const order = (await Order.findById(orderId).populate('user', 'name email')) as any
    if (!order) return
    const isCOD = order.paymentMethod === 'Cash On Delivery'
    const num = shortOrderId(orderId)

    // COD buyers got their receipt at checkout; online buyers get it now.
    if (!isCOD && order.user?.email) {
      try {
        const { sendPurchaseReceipt } = await import('@/emails')
        await sendPurchaseReceipt({ order })
      } catch (e) {
        console.error('Receipt email failed:', e)
      }
    }

    await notify({
      userId: String(order.user?._id ?? order.user),
      type: 'order_paid',
      title: `Payment received for order #${num}`,
      body: isCOD
        ? 'Thanks — your payment has been recorded.'
        : 'Thanks! The seller has your order and will start preparing it.',
      link: `/account/orders/${orderId}`,
      dedupeKey: `paid:${orderId}`,
    })

    // Online orders: sellers just got the "new order" alert, which already
    // means paid. COD orders: tell sellers the cash has been recorded.
    if (isCOD) {
      for (const vo of order.vendorOrders || []) {
        await notify({
          userId: String(vo.vendorId),
          type: 'order_paid',
          title: `Order #${num} has been paid`,
          body: `Payment recorded. Your payout for this order: $${Number(vo.vendorPayout || 0).toFixed(2)}.`,
          link: '/vendor/orders',
          dedupeKey: `paid:${orderId}`,
          email: true,
        })
      }
    }
  } catch (e) {
    console.error('Order-paid notifications failed:', e)
  }
}
