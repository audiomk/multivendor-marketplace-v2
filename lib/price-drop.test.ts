import { describe, expect, it } from 'vitest'
import { isPriceDrop } from './price-drop'
import { VendorProductSchema } from './validator'

describe('isPriceDrop', () => {
  it('is true only when the price goes down to something above zero', () => {
    expect(isPriceDrop(10, 8)).toBe(true)
    expect(isPriceDrop(10, 10)).toBe(false)
    expect(isPriceDrop(10, 12)).toBe(false)
    expect(isPriceDrop(10, 0)).toBe(false)
  })
})

describe('VendorProductSchema', () => {
  it('drops fields a seller must not set', () => {
    const parsed = VendorProductSchema.parse({
      name: 'Kettle',
      slug: 'kettle',
      category: 'Home',
      images: ['/a.jpg'],
      brand: 'Acme',
      description: 'A kettle',
      price: 10,
      listPrice: 0,
      countInStock: 2,
      isPublished: true,
      condition: 'used',
      avgRating: 5,
      numReviews: 900,
      boostTier: 'featured',
      vendorId: 'someone-else',
      tags: ['todays-deal'],
    })
    expect(parsed.condition).toBe('used')
    for (const field of ['avgRating', 'numReviews', 'boostTier', 'vendorId', 'tags']) {
      expect(parsed).not.toHaveProperty(field)
    }
  })
})
