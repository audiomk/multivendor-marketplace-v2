import { Model, model, models, Schema, Types } from 'mongoose'

// One row per in-app (bell) notification. Emails/WhatsApp are sent alongside
// by lib/notify.ts; this collection is just the bell + notifications page.
export interface INotification {
  _id: Types.ObjectId
  userId: Types.ObjectId
  type: string
  title: string
  body: string
  link: string
  readAt?: Date | null
  // Same key for the same user is stored once, so a retried webhook or a
  // double click can't create duplicates.
  dedupeKey?: string
  createdAt: Date
  updatedAt: Date
}

const notificationSchema = new Schema<INotification>(
  {
    userId:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type:      { type: String, required: true },
    title:     { type: String, required: true },
    body:      { type: String, default: '' },
    link:      { type: String, default: '' },
    readAt:    { type: Date, default: null },
    dedupeKey: { type: String },
  },
  { timestamps: true }
)

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 })
notificationSchema.index(
  { userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
)
// Old notifications clean themselves up after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 })

const Notification =
  (models.Notification as Model<INotification>) ||
  model<INotification>('Notification', notificationSchema)
export default Notification
