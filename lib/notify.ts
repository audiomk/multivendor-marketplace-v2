// Notifications: the bell (always), plus optional email and WhatsApp.
// Deliberately NOT a 'use server' file — these trust their caller and must
// not be callable from the browser. Every function here swallows its own
// errors: a failed notification must never fail the order/payment/message
// that triggered it.
import { connectToDatabase } from './db'
import Notification from './db/models/notification.model'
import User from './db/models/user.model'
import { SUPPORT_EMAIL } from './constants'
import { isWhatsAppApiConfigured, sendWhatsAppTemplate } from './whatsapp'

export type NotifyInput = {
  userId: string
  type: string
  title: string
  body?: string
  link?: string
  // Same key + same user is only ever notified once (bell, email, WhatsApp).
  dedupeKey?: string
  // Send an email too (skipped if the user turned notification emails off).
  email?: boolean | { subject?: string; buttonText?: string }
  // Send a WhatsApp template too (vendors with a verified number only, and
  // only once WHATSAPP_* env vars are set).
  whatsapp?: { template: string; params: string[] }
}

export const shortOrderId = (id: unknown) => String(id).slice(-6).toUpperCase()

function isDuplicateKeyError(e: unknown) {
  return typeof e === 'object' && e !== null && (e as { code?: number }).code === 11000
}

export async function notify(input: NotifyInput): Promise<void> {
  try {
    await connectToDatabase()
    try {
      await Notification.create({
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body ?? '',
        link: input.link ?? '',
        dedupeKey: input.dedupeKey,
      })
    } catch (e) {
      if (isDuplicateKeyError(e)) return // already notified about this
      throw e
    }

    if (!input.email && !input.whatsapp) return
    const user = (await User.findById(input.userId)
      .select('email emailNotifications vendorProfile')
      .lean()) as {
      email?: string
      emailNotifications?: boolean
      vendorProfile?: { whatsappNumber?: string; whatsappVerified?: boolean } | null
    } | null
    if (!user) return

    if (input.email && user.email && user.emailNotifications !== false) {
      const opts = typeof input.email === 'object' ? input.email : {}
      try {
        const { sendNotificationEmail } = await import('@/emails')
        await sendNotificationEmail({
          to: user.email,
          subject: opts.subject || input.title,
          title: input.title,
          body: input.body ?? '',
          link: input.link || '/account/notifications',
          buttonText: opts.buttonText,
        })
      } catch (e) {
        console.error('Notification email failed:', input.type, e)
      }
    }

    const wa = user.vendorProfile
    if (input.whatsapp && isWhatsAppApiConfigured() && wa?.whatsappVerified && wa.whatsappNumber) {
      try {
        await sendWhatsAppTemplate({ toPhone: wa.whatsappNumber, ...input.whatsapp })
      } catch (e) {
        console.error('Notification WhatsApp failed:', input.type, e)
      }
    }
  } catch (e) {
    console.error('notify failed:', input.type, e)
  }
}

// Bell for every admin account; one email to the support inbox (not to each
// admin's personal address).
export async function notifyAdmins(
  input: Omit<NotifyInput, 'userId' | 'whatsapp'>
): Promise<void> {
  try {
    await connectToDatabase()
    const admins = (await User.find({ role: { $in: ['Admin', 'admin'] } })
      .select('_id')
      .lean()) as { _id: unknown }[]
    for (const a of admins) {
      await notify({ ...input, userId: String(a._id), email: false })
    }
    if (input.email) {
      const opts = typeof input.email === 'object' ? input.email : {}
      try {
        const { sendNotificationEmail } = await import('@/emails')
        await sendNotificationEmail({
          to: SUPPORT_EMAIL,
          subject: opts.subject || `[Admin] ${input.title}`,
          title: input.title,
          body: input.body ?? '',
          link: input.link || '/admin/overview',
          buttonText: opts.buttonText,
          showManageLink: false,
        })
      } catch (e) {
        console.error('Admin notification email failed:', input.type, e)
      }
    }
  } catch (e) {
    console.error('notifyAdmins failed:', input.type, e)
  }
}

// Clear the bell for something the user has now seen (e.g. opening a chat).
export async function markNotificationsReadByLink(userId: string, link: string) {
  try {
    await connectToDatabase()
    await Notification.updateMany(
      { userId, link, readAt: null },
      { $set: { readAt: new Date() } }
    )
  } catch (e) {
    console.error('markNotificationsReadByLink failed:', e)
  }
}
