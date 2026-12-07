// Stock bookkeeping for orders. Deliberately NOT a 'use server' file: these
// helpers trust their caller and must not be callable from the browser.
//
// Every order deducts stock exactly once, tracked by order.stockDeducted:
//   - Cash On Delivery: at checkout (strict — fails the order if the item
//     sold out meanwhile, so two buyers can't both take the last one).
//   - Online payments: when the payment is confirmed (lenient — the money is
//     already taken, so stock is floored at 0 rather than failing).
// Marking a COD order paid later finds the flag set and does nothing.
import Order from './db/models/order.model'
import Product from './db/models/product.model'

type Line = { product: unknown; quantity: number; name?: string }

export async function deductStockForOrder(
  orderId: string,
  { strict = false }: { strict?: boolean } = {}
) {
  // Claim the deduction atomically so concurrent webhooks / admin clicks
  // can't both run it.
  const order = await Order.findOneAndUpdate(
    { _id: orderId, stockDeducted: { $ne: true } },
    { $set: { stockDeducted: true } },
    { new: true }
  )
  if (!order) return false // already deducted (or no such order)

  const items = order.items as unknown as Line[]
  const done: Line[] = []
  try {
    for (const item of items) {
      if (strict) {
        const res = await Product.updateOne(
          { _id: item.product, countInStock: { $gte: item.quantity } },
          { $inc: { countInStock: -item.quantity } }
        )
        if (res.modifiedCount !== 1) {
          throw new Error(`Sorry, "${item.name ?? 'an item'}" just sold out or has fewer left than you ordered. Please review your cart.`)
        }
      } else {
        await Product.updateOne({ _id: item.product }, [
          { $set: { countInStock: { $max: [0, { $subtract: ['$countInStock', item.quantity] }] } } },
        ])
      }
      done.push(item)
    }
  } catch (err) {
    // Undo what was taken so a failed checkout doesn't leak stock.
    for (const item of done) {
      await Product.updateOne({ _id: item.product }, { $inc: { countInStock: item.quantity } })
    }
    await Order.updateOne({ _id: orderId }, { $set: { stockDeducted: false } })
    throw err
  }
  return true
}

// Put stock back for an order that is being removed before delivery
// (e.g. a cancelled Cash On Delivery order).
export async function restoreStockForOrder(orderId: string) {
  const order = await Order.findOneAndUpdate(
    { _id: orderId, stockDeducted: true, isDelivered: { $ne: true } },
    { $set: { stockDeducted: false } },
    { new: true }
  )
  if (!order) return false
  for (const item of order.items as unknown as Line[]) {
    await Product.updateOne({ _id: item.product }, { $inc: { countInStock: item.quantity } })
  }
  return true
}
