import { Metadata } from 'next'
import Link from 'next/link'
import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import WhatsAppForm from './whatsapp-form'
import ListingSettingsForm from './listing-settings-form'
import { isWhatsAppApiConfigured } from '@/lib/whatsapp'

export const metadata: Metadata = { title: 'Vendor Settings' }

export default async function VendorSettingsPage() {
  const session     = await auth()
  const vendorId    = (session?.user as any)?.id

  await connectToDatabase()
  const user = await User.findById(vendorId).lean() as any
  const profile = user?.vendorProfile

  return (
    <div className='max-w-2xl'>
      <h1 className='text-2xl font-bold mb-2'>Vendor Settings</h1>
      <p className='mb-6 text-sm'>
        <Link className='underline' href='/sell-guide'>Read the seller guides</Link>
      </p>

      {/* Store Info */}
      <Card className='mb-6'>
        <CardHeader>
          <CardTitle>Store Information</CardTitle>
        </CardHeader>
        <CardContent className='space-y-2 text-sm'>
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>Store Name</span>
            <span className='font-medium'>{profile?.storeName}</span>
          </div>
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>Store URL</span>
            <span className='font-medium'>/store/{profile?.storeSlug}</span>
          </div>
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>Commission Rate</span>
            <span className='font-medium'>{profile?.commission}%</span>
          </div>
          <div className='flex justify-between'>
            <span className='text-muted-foreground'>Status</span>
            <span className={`font-medium ${
              profile?.isApproved ? 'text-green-600' : 'text-yellow-600'
            }`}>
              {profile?.isApproved ? '✓ Approved' : '⏳ Pending'}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* WhatsApp order alerts */}
      <Card className='mb-6'>
        <CardHeader>
          <CardTitle>WhatsApp Order Alerts</CardTitle>
        </CardHeader>
        <CardContent>
          <WhatsAppForm
            currentNumber={profile?.whatsappNumber || ''}
            isVerified={!!profile?.whatsappVerified}
            codeVerification={isWhatsAppApiConfigured()}
          />
        </CardContent>
      </Card>

      <Card className='mb-6'>
        <CardHeader>
          <CardTitle>On your listings</CardTitle>
        </CardHeader>
        <CardContent>
          <ListingSettingsForm
            currentCity={profile?.city || ''}
            currentShowWhatsApp={!!profile?.showWhatsApp}
            numberVerified={!!profile?.whatsappVerified}
          />
        </CardContent>
      </Card>

      {/* Payouts */}
      <Card>
        <CardHeader>
          <CardTitle>Payouts</CardTitle>
        </CardHeader>
        <CardContent className='text-sm text-muted-foreground space-y-2'>
          <p>
            Your earnings from each sale are paid out by the Indaba Cart team
            via EcoCash or bank transfer. You can track what&apos;s owed and
            paid under Earnings.
          </p>
          <p>
            To set or change where your payouts go, email{' '}
            <a className='underline' href='mailto:support@indabacart.com'>support@indabacart.com</a>.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}