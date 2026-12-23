// Which sellers have a public WhatsApp button. Not a 'use server' file.
// Numbers stay on the server: pages link to /api/whatsapp, which redirects.
import { connectToDatabase } from './db'
import User from './db/models/user.model'

// All must hold: the seller switched the button on, the number is verified,
// and the store isn't suspended.
export const PUBLIC_WHATSAPP_FILTER = {
  'vendorProfile.showWhatsApp': true,
  'vendorProfile.whatsappVerified': true,
  'vendorProfile.isApproved': true,
  'vendorProfile.whatsappNumber': { $nin: ['', null] },
}

export async function getWhatsAppSellerIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set()
  await connectToDatabase()
  const sellers = await User.find({ _id: { $in: ids }, ...PUBLIC_WHATSAPP_FILTER })
    .select('_id')
    .lean()
  return new Set(sellers.map((s) => String(s._id)))
}
