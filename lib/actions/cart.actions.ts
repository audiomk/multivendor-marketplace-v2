'use server'

import mongoose from 'mongoose'
import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import { OrderItem } from '@/types'
import { hydrateCartItems, type CartRef } from '@/lib/cart-server'

const MAX_LINES = 50
const MAX_QTY = 99

async function requireUserId() {
  const session = await auth()
  const id = session?.user?.id
  if (!id) throw new Error('Not logged in')
  return id
}

// Keep only well-formed references; collapse duplicates of the same variant.
function cleanRefs(input: unknown): CartRef[] {
  if (!Array.isArray(input)) return []
  const map = new Map<string, CartRef>()
  for (const raw of input.slice(0, MAX_LINES * 2)) {
    const product = String(raw?.product ?? '')
    const quantity = Math.floor(Number(raw?.quantity))
    if (!mongoose.isValidObjectId(product) || !(quantity >= 1)) continue
    const color = raw?.color ? String(raw.color).slice(0, 40) : undefined
    const size = raw?.size ? String(raw.size).slice(0, 40) : undefined
    const key = `${product}|${color ?? ''}|${size ?? ''}`
    const existing = map.get(key)
    if (existing) existing.quantity = Math.min(MAX_QTY, existing.quantity + quantity)
    else map.set(key, { product, quantity: Math.min(MAX_QTY, quantity), color, size })
  }
  return [...map.values()].slice(0, MAX_LINES)
}

async function save(userId: string, refs: CartRef[]) {
  await User.updateOne({ _id: userId }, { $set: { cart: refs } })
}

// Called right after a user signs in on this device: merge whatever they
// added as a guest into the cart saved on their account.
export async function syncCartOnLogin(guestItems: CartRef[]) {
  try {
    const userId = await requireUserId()
    await connectToDatabase()
    const user = (await User.findById(userId).select('cart').lean()) as any
    const saved: CartRef[] = (user?.cart ?? []).map((c: any) => ({
      product: String(c.product),
      quantity: c.quantity,
      color: c.color,
      size: c.size,
    }))
    const merged = cleanRefs([...saved, ...cleanRefs(guestItems)])
    const items = await hydrateCartItems(merged)
    await save(
      userId,
      items.map((i) => ({ product: i.product, quantity: i.quantity, color: i.color, size: i.size }))
    )
    return { success: true as const, items }
  } catch {
    return { success: false as const, items: [] as OrderItem[] }
  }
}

// Called (debounced) whenever a signed-in user's cart changes.
export async function saveMyCart(items: CartRef[]) {
  try {
    const userId = await requireUserId()
    await connectToDatabase()
    await save(userId, cleanRefs(items))
    return { success: true }
  } catch {
    return { success: false }
  }
}
