import { describe, expect, it } from 'vitest'
import { trimOrderForViewer } from './order-privacy'

const order = () => ({
  user: 'buyer',
  paymentResult: { id: 'ref', status: 'PAID', email_address: 'a@b.c', paynowPollUrl: 'https://poll' },
  vendorOrders: ['seller-a', 'seller-b'].map((id) => ({
    vendorId: { _id: id, name: id, vendorProfile: { storeName: id, whatsappNumber: '263', whatsappVerified: true } },
    status: 'pending',
    commission: 1,
    vendorPayout: 9,
  })),
})

describe('trimOrderForViewer', () => {
  it('hides seller contacts and payouts from the buyer', () => {
    const o = trimOrderForViewer(order(), { userId: 'buyer', isAdmin: false })
    for (const vo of o.vendorOrders) {
      expect(vo.vendorId.vendorProfile).toEqual({ storeName: vo.vendorId._id })
      expect(vo).not.toHaveProperty('vendorPayout')
      expect(vo).not.toHaveProperty('commission')
      expect(vo.status).toBe('pending')
    }
    expect(o.paymentResult).toEqual({ id: 'ref', status: 'PAID', email_address: 'a@b.c' })
  })

  it('lets a seller see only their own payout, not the payer email', () => {
    const o = trimOrderForViewer(order(), { userId: 'seller-a', isAdmin: false })
    expect(o.vendorOrders[0].vendorPayout).toBe(9)
    expect(o.vendorOrders[1]).not.toHaveProperty('vendorPayout')
    expect(o.paymentResult).toEqual({ id: 'ref', status: 'PAID' })
  })

  it('keeps contacts and payouts for admins, but never the poll link', () => {
    const o = trimOrderForViewer(order(), { userId: 'admin', isAdmin: true })
    expect(o.vendorOrders[1].vendorPayout).toBe(9)
    expect(o.vendorOrders[1].vendorId.vendorProfile.whatsappNumber).toBe('263')
    expect(o.paymentResult).not.toHaveProperty('paynowPollUrl')
  })
})
