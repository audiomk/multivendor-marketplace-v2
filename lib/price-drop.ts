// Tells people who saved a product that it got cheaper. Not a 'use server'
// file: it trusts its caller.
import { connectToDatabase } from './db'
import User from './db/models/user.model'
import { notify } from './notify'
import { formatCurrency } from './utils'

export function isPriceDrop(oldPrice: number, newPrice: number) {
  return newPrice > 0 && newPrice < oldPrice
}

// Never throws: saving a product must not fail because an alert did.
export async function notifyPriceDrop(input: {
  productId: string
  name: string
  slug: string
  oldPrice: number
  newPrice: number
  sellerId?: string
}): Promise<void> {
  if (!isPriceDrop(input.oldPrice, input.newPrice)) return
  try {
    await connectToDatabase()
    const savers = await User.find({ wishlist: input.productId }).select('_id').lean()
    const userIds = savers.map((u) => String(u._id)).filter((id) => id !== input.sellerId)
    // One alert per product per day, however often the price is edited.
    const day = new Date().toISOString().slice(0, 10)
    for (let i = 0; i < userIds.length; i += 10) {
      await Promise.all(
        userIds.slice(i, i + 10).map((userId) =>
          notify({
            userId,
            type: 'price_drop',
            title: `Price drop: ${input.name}`,
            body: `Now ${formatCurrency(input.newPrice)}, was ${formatCurrency(input.oldPrice)}.`,
            link: `/product/${input.slug}`,
            dedupeKey: `price-drop:${input.productId}:${day}`,
            email: true,
          })
        )
      )
    }
  } catch (error) {
    console.error('Price drop alerts failed:', input.productId, error)
  }
}
