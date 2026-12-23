import { Model, model, models, Schema, HydratedDocument } from 'mongoose'
import { DEFAULT_COMMISSION } from '../../constants'

export interface IVendorProfile {
  storeName: string
  storeSlug: string
  bio: string
  logo: string
  isApproved: boolean
  commission: number
  whatsappNumber: string
  whatsappVerified: boolean
  city?: string
  // The seller's opt-in to a public WhatsApp button on their listings.
  showWhatsApp?: boolean
}

export interface IVerification {
  idFrontUrl: string
  idBackUrl: string
  idStatus: 'none' | 'pending' | 'approved' | 'rejected'
  idSubmittedAt?: Date
  idReviewedAt?: Date
  idRejectReason: string
  taxDocUrl: string
  taxExpiryDate?: Date
  taxStatus: 'none' | 'pending' | 'approved' | 'rejected' | 'expired'
  taxSubmittedAt?: Date
  taxReviewedAt?: Date
  taxRejectReason: string
  selfieUrl: string
  selfieStatus: 'none' | 'pending' | 'approved' | 'rejected'
  selfieSubmittedAt?: Date
  selfieReviewedAt?: Date
  selfieRejectReason: string
  isVerified: boolean
}

// 1. Updated interface containing the new password-reset properties
export interface IUser {
  _id: string
  email: string
  name: string
  role: 'User' | 'vendor' | 'admin' | 'Admin'
  password?: string
  image?: string
  emailVerified: boolean
  vendorProfile?: IVendorProfile | null
  verification?: IVerification | null
  resetToken?: string | null           // <-- Added this
  resetTokenExpires?: Date | null      // <-- Added this
  wishlist?: string[]
  emailNotifications?: boolean
  whatsappOtp?: {
    codeHash: string
    number: string
    expiresAt: Date
    attempts: number
    sentAt: Date
    sendsInWindow: number
    windowStart: Date
  } | null
  cart?: { product: string; quantity: number; color?: string; size?: string }[]
}

const vendorProfileSchema = new Schema<IVendorProfile>({
  storeName:       { type: String, default: '' },
  storeSlug:       { type: String, default: '' },
  bio:             { type: String, default: '' },
  logo:            { type: String, default: '' },
  isApproved:      { type: Boolean, default: false },
  commission:      { type: Number, default: DEFAULT_COMMISSION },
  whatsappNumber:   { type: String, default: '' },
  whatsappVerified: { type: Boolean, default: false },
  city:             { type: String, default: '' },
  showWhatsApp:     { type: Boolean, default: false },
}, { _id: false })

const verificationSchema = new Schema<IVerification>({
  idFrontUrl:          { type: String, default: '' },
  idBackUrl:           { type: String, default: '' },
  idStatus:            { type: String, enum: ['none','pending','approved','rejected'], default: 'none' },
  idSubmittedAt:       { type: Date },
  idReviewedAt:        { type: Date },
  idRejectReason:      { type: String, default: '' },
  taxDocUrl:           { type: String, default: '' },
  taxExpiryDate:       { type: Date },
  taxStatus:           { type: String, enum: ['none','pending','approved','rejected','expired'], default: 'none' },
  taxSubmittedAt:      { type: Date },
  taxReviewedAt:       { type: Date },
  taxRejectReason:     { type: String, default: '' },
  selfieUrl:           { type: String, default: '' },
  selfieStatus:        { type: String, enum: ['none','pending','approved','rejected'], default: 'none' },
  selfieSubmittedAt:   { type: Date },
  selfieReviewedAt:    { type: Date },
  selfieRejectReason:  { type: String, default: '' },
  isVerified:          { type: Boolean, default: false },
}, { _id: false })

const userSchema = new Schema<IUser>(
  {
    email:         { type: String, required: true, unique: true },
    name:          { type: String, required: true },
    role:          { type: String, required: true, default: 'User',
                     enum: ['User', 'vendor', 'admin', 'Admin'] },
    password:      { type: String },
    image:         { type: String },
    emailVerified: { type: Boolean, default: false },
    vendorProfile: { type: vendorProfileSchema, default: null },
    verification:  { type: verificationSchema,  default: null },
    resetToken:        { type: String, default: null },
    resetTokenExpires: { type: Date, default: null },
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    // Order/message notification emails. Receipts and password resets are
    // always sent; the bell always works.
    emailNotifications: { type: Boolean, default: true },
    // One-time WhatsApp verification code (hashed). Never selected by
    // default, so it can't leak into sessions or pages.
    whatsappOtp: {
      type: {
        _id: false,
        codeHash:      { type: String },
        number:        { type: String },
        expiresAt:     { type: Date },
        attempts:      { type: Number, default: 0 },
        sentAt:        { type: Date },
        sendsInWindow: { type: Number, default: 0 },
        windowStart:   { type: Date },
      },
      default: null,
      select: false,
    },
    // Saved shopping cart: references only (never prices) — everything else
    // is re-read from the Product collection when the cart is restored.
    cart: {
      type: [
        {
          _id: false,
          product:  { type: Schema.Types.ObjectId, ref: 'Product', required: true },
          quantity: { type: Number, required: true, min: 1 },
          color:    { type: String },
          size:     { type: String },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
)

// 2. Cast the model using Model<IUser>
const User = (models.User as Model<IUser>) || model<IUser>('User', userSchema)
export default User

// 3. Optional helper type for elsewhere in your Next.js app
export type UserDocument = HydratedDocument<IUser>