/* eslint-disable @typescript-eslint/no-explicit-any */
'use server'

import { SELLER_NAME_FIELDS } from '../constants'
import { connectToDatabase } from '@/lib/db'
import Dispute from '@/lib/db/models/dispute.model'
import { auth } from '@/auth'
import { revalidatePath } from 'next/cache'
import { formatError } from '../utils'
import { checkAdmin } from './auth-guards'
import { notify, shortOrderId } from '../notify'

async function requireUserId() {
  const session = await auth()
  if (!session?.user) throw new Error('Not logged in')
  return (session.user as any).id as string
}

export async function getMyDisputes() {
  try {
    const userId = await requireUserId()
    await connectToDatabase()
    const disputes = await Dispute.find({ buyerId: userId })
      .populate('orderId', '_id totalPrice')
      .populate('vendorId', SELLER_NAME_FIELDS)
      .sort({ createdAt: -1 })
      .lean()
    return { success: true, data: JSON.parse(JSON.stringify(disputes)) }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getVendorDisputes() {
  try {
    const userId = await requireUserId()
    await connectToDatabase()
    const disputes = await Dispute.find({ vendorId: userId })
      .populate('orderId', '_id totalPrice')
      .populate('buyerId', 'name')
      .sort({ createdAt: -1 })
      .lean()
    return { success: true, data: JSON.parse(JSON.stringify(disputes)) }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getAllDisputes() {
  try {
    await checkAdmin()
    await connectToDatabase()
    const disputes = await Dispute.find()
      // Delivery phone is the buyer's contact number for this order.
      .populate('orderId', '_id totalPrice shippingAddress.phone')
      .populate('buyerId', 'name email')
      .populate('vendorId', 'name email vendorProfile')
      .sort({ createdAt: -1 })
      .lean()
    return { success: true, data: JSON.parse(JSON.stringify(disputes)) }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

const DISPUTE_STATUS_TEXT: Record<string, string> = {
  under_review: 'is being reviewed by the Indaba Cart team',
  resolved: 'has been resolved',
  rejected: 'was closed without action',
}

async function notifyDisputeUpdate(dispute: any, status: string, resolution?: string) {
  const num = shortOrderId(dispute.orderId)
  const text = DISPUTE_STATUS_TEXT[status]
  if (!text) return
  const outcome = resolution?.trim() ? `\nOutcome: ${resolution.trim()}` : ''
  await notify({
    userId: String(dispute.buyerId),
    type: 'dispute',
    title: `Your report on order #${num} ${text}`,
    body: `Reason: ${dispute.reason}${outcome}`,
    link: '/account/disputes',
    dedupeKey: `dispute:${dispute._id}:${status}`,
    email: { buttonText: 'View your report' },
  })
  if (status === 'resolved' || status === 'rejected') {
    await notify({
      userId: String(dispute.vendorId),
      type: 'dispute',
      title: `Report on order #${num} ${text}`,
      body: `Reason: ${dispute.reason}${outcome}`,
      link: '/vendor/disputes',
      dedupeKey: `dispute:${dispute._id}:${status}`,
      email: { buttonText: 'View the report' },
    })
  }
}

export async function updateDisputeStatus({
  disputeId,
  status,
  resolution,
}: {
  disputeId: string
  status: 'under_review' | 'resolved' | 'rejected'
  resolution?: string
}) {
  try {
    await checkAdmin()
    await connectToDatabase()
    const dispute = (await Dispute.findByIdAndUpdate(disputeId, {
      status,
      resolution: resolution || '',
      resolvedAt: ['resolved', 'rejected'].includes(status) ? new Date() : undefined,
    }, { new: true }).lean()) as any
    if (dispute) await notifyDisputeUpdate(dispute, status, resolution)
    revalidatePath('/admin/disputes')
    return { success: true, message: 'Dispute updated' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}
