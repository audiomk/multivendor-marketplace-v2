/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The quick upload against stand-ins for sign-in and the database.
const created: any[] = []
let vendor: any

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: 'seller-1' } }) }))
vi.mock('@/lib/db', () => ({ connectToDatabase: async () => {} }))
vi.mock('@/lib/db/models/user.model', () => ({
  default: { findById: () => ({ select: () => ({ lean: async () => vendor }) }) },
}))
vi.mock('@/lib/db/models/product.model', () => ({
  default: {
    exists: async ({ slug }: any) => created.some((p) => p.slug === slug),
    create: async (doc: any) => created.push(doc),
  },
}))

import { createVendorProductsBulk, type QuickProduct } from './actions/vendor.actions'

const item = (changes: Partial<QuickProduct> = {}): QuickProduct => ({
  key: 'a',
  name: 'Blue dress',
  price: 20,
  countInStock: 1,
  image: 'https://example.com/a.jpg',
  category: 'Clothes',
  condition: '',
  sizes: [],
  ...changes,
})

beforeEach(() => {
  created.length = 0
  vendor = { role: 'vendor', vendorProfile: { isApproved: true } }
})

describe('createVendorProductsBulk', () => {
  it('publishes under the signed-in seller, with no made-up colours or discount', async () => {
    const res = await createVendorProductsBulk([item()])
    expect(res.saved).toEqual(['a'])
    expect(created[0]).toMatchObject({
      vendorId: 'seller-1', slug: 'blue-dress', isPublished: true,
      colors: [], sizes: [], tags: [], listPrice: 0,
    })
  })

  it('gives two items with one name different addresses', async () => {
    await createVendorProductsBulk([item(), item({ key: 'b' })])
    expect(created[0].slug).not.toBe(created[1].slug)
  })

  it('saves the good items and reports the bad ones', async () => {
    const res = await createVendorProductsBulk([
      item({ key: 'no-price', price: 0 }),
      item({ key: 'no-photo', image: 'javascript:alert(1)' }),
      item({ key: 'good' }),
    ])
    expect(res.saved).toEqual(['good'])
    expect(res.failed.map((f) => f.key)).toEqual(['no-price', 'no-photo'])
  })

  it('refuses a suspended seller', async () => {
    vendor = { role: 'vendor', vendorProfile: { isApproved: false } }
    const res = await createVendorProductsBulk([item()])
    expect(res.success).toBe(false)
    expect(created).toHaveLength(0)
  })
})
