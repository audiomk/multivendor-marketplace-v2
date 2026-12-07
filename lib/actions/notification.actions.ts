'use server'

import mongoose from 'mongoose'
import { revalidatePath } from 'next/cache'
import { auth } from '@/auth'
import { connectToDatabase } from '../db'
import Notification from '../db/models/notification.model'
import User from '../db/models/user.model'
import Boost from '../db/models/boost.model'
import { formatError } from '../utils'
import { notify } from '../notify'

async function currentUser() {
  const session = await auth()
  const id = (session?.user as { id?: string } | undefined)?.id
  if (!id || !mongoose.isValidObjectId(id)) return null
  return { id, role: (session!.user as { role?: string }).role }
}

// Boost "ends in 24h" / "has ended" reminders. There's no background job, so
// they're created the next time the vendor's bell refreshes; dedupe keys
// make sure each fires once per boost.
async function checkBoostReminders(vendorId: string) {
  const now = new Date()
  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const boosts = (await Boost.find({
    vendorId,
    paymentStatus: 'paid',
    expiresAt: { $gt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), $lte: soon },
  })
    .populate('productId', 'name')
    .lean()) as unknown as {
    _id: unknown
    tier: string
    expiresAt: Date
    productId?: { name?: string } | null
  }[]
  for (const b of boosts) {
    const name = b.productId?.name || 'your product'
    const ended = new Date(b.expiresAt) <= now
    await notify({
      userId: vendorId,
      type: ended ? 'boost_ended' : 'boost_ending',
      title: ended ? `Boost ended: ${name}` : `Boost ends within 24 hours: ${name}`,
      body: ended
        ? 'Your boost has finished. Boost it again to stay at the top.'
        : 'Renew now if you want to keep the extra visibility.',
      link: '/vendor/boost',
      dedupeKey: `${ended ? 'boost-ended' : 'boost-ending'}:${b._id}`,
    })
  }
}

export async function getMyNotificationCount(): Promise<number> {
  try {
    const me = await currentUser()
    if (!me) return 0
    await connectToDatabase()
    if (me.role === 'vendor') await checkBoostReminders(me.id)
    return await Notification.countDocuments({ userId: me.id, readAt: null })
  } catch {
    return 0
  }
}

export type NotificationItem = {
  _id: string
  type: string
  title: string
  body: string
  link: string
  read: boolean
  createdAt: string
}

export async function getMyNotifications(): Promise<NotificationItem[]> {
  const me = await currentUser()
  if (!me) return []
  await connectToDatabase()
  const rows = await Notification.find({ userId: me.id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean()
  return rows.map((n) => ({
    _id: n._id.toString(),
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    read: !!n.readAt,
    createdAt: new Date(n.createdAt).toISOString(),
  }))
}

export async function markNotificationRead(id: string) {
  try {
    const me = await currentUser()
    if (!me) throw new Error('Not logged in')
    if (!mongoose.isValidObjectId(id)) throw new Error('Invalid notification')
    await connectToDatabase()
    await Notification.updateOne(
      { _id: id, userId: me.id, readAt: null },
      { $set: { readAt: new Date() } }
    )
    return { success: true }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function markAllNotificationsRead() {
  try {
    const me = await currentUser()
    if (!me) throw new Error('Not logged in')
    await connectToDatabase()
    await Notification.updateMany(
      { userId: me.id, readAt: null },
      { $set: { readAt: new Date() } }
    )
    revalidatePath('/account/notifications')
    return { success: true }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getEmailNotificationsSetting(): Promise<boolean> {
  const me = await currentUser()
  if (!me) return true
  await connectToDatabase()
  const u = (await User.findById(me.id).select('emailNotifications').lean()) as
    | { emailNotifications?: boolean }
    | null
  return u?.emailNotifications !== false
}

export async function setEmailNotifications(enabled: boolean) {
  try {
    const me = await currentUser()
    if (!me) throw new Error('Not logged in')
    await connectToDatabase()
    await User.updateOne({ _id: me.id }, { $set: { emailNotifications: !!enabled } })
    revalidatePath('/account/manage')
    return { success: true, message: enabled ? 'Emails turned on' : 'Emails turned off' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}
