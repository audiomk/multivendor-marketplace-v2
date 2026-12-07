'use server'

import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import { auth } from '@/auth'
import { revalidatePath } from 'next/cache'
import { formatError } from '../utils'
import { checkAdmin } from './auth-guards'
import { notify, notifyAdmins } from '../notify'

async function requireUser() {
  const session = await auth()
  if (!session?.user) throw new Error('Not logged in')
  return (session.user as any).id as string
}

// Ensure verification object exists before updating fields
async function ensureVerification(userId: string) {
  const user = await User.findById(userId).select('verification').lean() as any
  if (!user?.verification) {
    await User.findByIdAndUpdate(userId, {
      verification: {
        idStatus:     'none',
        taxStatus:    'none',
        selfieStatus: 'none',
        isVerified:   false,
      }
    })
  }
}

async function notifyVerificationSubmitted(userId: string) {
  const u = (await User.findById(userId).select('name vendorProfile').lean()) as any
  const who = u?.vendorProfile?.storeName || u?.name || 'A user'
  await notifyAdmins({
    type: 'verification_submitted',
    title: `Verification documents from ${who}`,
    body: 'Documents are waiting for your review.',
    link: '/admin/verifications',
  })
}

export async function submitIdVerification({
  idFrontUrl,
  idBackUrl,
}: {
  idFrontUrl: string
  idBackUrl:  string
}) {
  try {
    const userId = await requireUser()
    await connectToDatabase()
    await ensureVerification(userId)
    await User.findByIdAndUpdate(userId, {
      $set: {
        'verification.idFrontUrl':    idFrontUrl,
        'verification.idBackUrl':     idBackUrl,
        'verification.idStatus':      'pending',
        'verification.idSubmittedAt': new Date(),
      }
    })
    revalidatePath('/vendor/verification')
    await notifyVerificationSubmitted(userId)
    return { success: true, message: 'ID submitted for review' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function submitTaxVerification({
  taxDocUrl,
  taxExpiryDate,
}: {
  taxDocUrl:     string
  taxExpiryDate: string
}) {
  try {
    const userId = await requireUser()
    await connectToDatabase()
    await ensureVerification(userId)
    await User.findByIdAndUpdate(userId, {
      $set: {
        'verification.taxDocUrl':      taxDocUrl,
        'verification.taxExpiryDate':  new Date(taxExpiryDate),
        'verification.taxStatus':      'pending',
        'verification.taxSubmittedAt': new Date(),
      }
    })
    revalidatePath('/vendor/verification')
    await notifyVerificationSubmitted(userId)
    return { success: true, message: 'Tax document submitted for review' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function submitSelfieVerification({
  selfieUrl,
}: {
  selfieUrl: string
}) {
  try {
    const userId = await requireUser()
    await connectToDatabase()
    await ensureVerification(userId)
    await User.findByIdAndUpdate(userId, {
      $set: {
        'verification.selfieUrl':         selfieUrl,
        'verification.selfieStatus':      'pending',
        'verification.selfieSubmittedAt': new Date(),
      }
    })
    revalidatePath('/vendor/verification')
    await notifyVerificationSubmitted(userId)
    return { success: true, message: 'Selfie submitted for review' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function submitBuyerIdVerification({
  idFrontUrl,
}: {
  idFrontUrl: string
}) {
  try {
    const userId = await requireUser()
    await connectToDatabase()
    await ensureVerification(userId)
    await User.findByIdAndUpdate(userId, {
      $set: {
        'verification.idFrontUrl':    idFrontUrl,
        'verification.idStatus':      'pending',
        'verification.idSubmittedAt': new Date(),
      }
    })
    revalidatePath('/account')
    await notifyVerificationSubmitted(userId)
    return { success: true, message: 'ID submitted for review' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function getMyVerification() {
  try {
    const userId = await requireUser()
    await connectToDatabase()
    const user = await User.findById(userId)
      .select('verification')
      .lean() as any
    return { success: true, data: user?.verification || null }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

export async function adminReviewVerification({
  userId,
  type,
  status,
  rejectReason = '',
}: {
  userId:        string
  type:          'id' | 'tax' | 'selfie'
  status:        'approved' | 'rejected'
  rejectReason?: string
}) {
  try {
    await checkAdmin()
    await connectToDatabase()
    const update: any = {
      $set: {
        [`verification.${type}Status`]:     status,
        [`verification.${type}ReviewedAt`]: new Date(),
      }
    }
    if (status === 'rejected') {
      update.$set[`verification.${type}RejectReason`] = rejectReason
    }
    await User.findByIdAndUpdate(userId, update)

    // Check if all approved → mark fully verified
    const user = await User.findById(userId)
      .select('verification')
      .lean() as any
    const v = user?.verification
    if (
      v?.idStatus     === 'approved' &&
      v?.taxStatus    === 'approved' &&
      v?.selfieStatus === 'approved'
    ) {
      await User.findByIdAndUpdate(userId, {
        $set: { 'verification.isVerified': true }
      })
    }

    const label = type === 'id' ? 'ID' : type === 'tax' ? 'tax document' : 'selfie'
    const isVendorUser = !!(await User.exists({ _id: userId, role: 'vendor' }))
    const fullyVerified = status === 'approved' && v?.idStatus === 'approved' &&
      v?.taxStatus === 'approved' && v?.selfieStatus === 'approved'
    await notify({
      userId,
      type: 'verification',
      title: fullyVerified
        ? 'You\'re verified! Your green badge is now showing'
        : status === 'approved'
          ? `Your ${label} was approved`
          : `Your ${label} was not approved`,
      body: status === 'rejected'
        ? (rejectReason ? `Reason: ${rejectReason}. ` : '') + 'You can upload it again.'
        : '',
      link: isVendorUser ? '/vendor/verification' : '/account/verification',
    })

    revalidatePath('/admin/verifications')
    return { success: true, message: `${type} ${status}` }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}