import { Metadata } from 'next'
import Link from 'next/link'
import { getMyNotifications } from '@/lib/actions/notification.actions'
import NotificationList from './notification-list'

const PAGE_TITLE = 'Notifications'
export const metadata: Metadata = { title: PAGE_TITLE }
export const dynamic = 'force-dynamic'

export default async function NotificationsPage() {
  const items = await getMyNotifications()
  return (
    <div className='max-w-2xl'>
      <div className='flex gap-2'>
        <Link href='/account'>Your Account</Link>
        <span>›</span>
        <span>{PAGE_TITLE}</span>
      </div>
      <NotificationList initialItems={items} />
    </div>
  )
}
