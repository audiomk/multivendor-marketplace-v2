import Product from '@/lib/db/models/product.model'
import { generateId, round2 } from '@/lib/utils'
import { OrderItem } from '@/types'

// Server-only helper (deliberately NOT a 'use server' file, so it is not
// exposed as a callable action).
export type CartRef = { product: string; quantity: number; color?: string; size?: string }

// Turn references into full cart items using CURRENT price and stock from
// the database. Unpublished / deleted / out-of-stock products are dropped.
export async function hydrateCartItems(refs: CartRef[]): Promise<OrderItem[]> {
  if (refs.length === 0) return []
  const products = (await Product.find({
    _id: { $in: refs.map((r) => r.product) },
    isPublished: true,
  }).lean()) as any[]
  const byId = new Map(products.map((p) => [String(p._id), p]))
  const items: OrderItem[] = []
  for (const r of refs) {
    const p = byId.get(r.product)
    if (!p || p.countInStock < 1) continue
    items.push({
      clientId: generateId(),
      product: String(p._id),
      name: p.name,
      slug: p.slug,
      category: p.category,
      image: p.images?.[0] ?? '',
      price: round2(p.price),
      countInStock: p.countInStock,
      quantity: Math.min(r.quantity, p.countInStock),
      color: r.color,
      size: r.size,
    })
  }
  return items
}

