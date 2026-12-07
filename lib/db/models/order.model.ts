import { IOrderInput } from '@/types'
import { Document, Model, model, models, Schema } from 'mongoose'

export interface IOrder extends Document, IOrderInput {
  _id: string
  stockDeducted?: boolean
  createdAt: Date
  updatedAt: Date
}

const orderSchema = new Schema<IOrder>(
  {
    user: {
      type: Schema.Types.ObjectId as unknown as typeof String,
      ref: 'User',
      required: true,
    },
    items: [
      {
        product: {
          type: Schema.Types.ObjectId,
          ref: 'Product',
          required: true,
        },
        clientId: { type: String, required: true },
        name: { type: String, required: true },
        slug: { type: String, required: true },
        image: { type: String, required: true },
        category: { type: String, required: true },
        price: { type: Number, required: true },
        countInStock: { type: Number, required: true },
        quantity: { type: Number, required: true },
        size: { type: String },
        color: { type: String },
      },
    ],
    vendorOrders: [
  {
    vendorId:        { type: Schema.Types.ObjectId, ref: 'User' },
    items:           [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    subtotal:        { type: Number, default: 0 },
    commission:      { type: Number, default: 0 },
    vendorPayout:    { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'processing', 'shipped', 'delivered'],
      default: 'pending',
    },
    stripeTransferId: { type: String, default: '' },
    // Separate from fulfillment `status` above — Stripe Connect does not
    // support Zimbabwe-based recipients, so most vendors here will never
    // get a stripeTransferId and must be paid out manually. This is the
    // actual "has this vendor been paid their cut" record.
    payoutStatus: {
      type: String,
      enum: ['unpaid', 'paid'],
      default: 'unpaid',
    },
    payoutMethod:    { type: String, default: '' }, // 'stripe' | 'ecocash' | 'bank_transfer' | 'other'
    payoutReference: { type: String, default: '' },
    payoutNotes:     { type: String, default: '' },
    payoutPaidAt:    { type: Date },
  },
],
    shippingAddress: {
      fullName: { type: String, required: true },
      street: { type: String, required: true },
      city: { type: String, required: true },
      postalCode: { type: String, required: true },
      country: { type: String, required: true },
      province: { type: String, required: true },
      phone: { type: String, required: true },
    },
    expectedDeliveryDate: { type: Date, required: true },
    paymentMethod: { type: String, required: true },
    paymentResult: { id: String, status: String, email_address: String },
    itemsPrice: { type: Number, required: true },
    shippingPrice: { type: Number, required: true },
    taxPrice: { type: Number, required: true },
    totalPrice: { type: Number, required: true },
    isPaid: { type: Boolean, required: true, default: false },
    paidAt: { type: Date },
    isDelivered: { type: Boolean, required: true, default: false },
    deliveredAt: { type: Date },
    // Set once this order's items have been taken out of stock (lib/stock.ts).
    stockDeducted: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
)

const Order =
  (models.Order as Model<IOrder>) || model<IOrder>('Order', orderSchema)

export default Order
