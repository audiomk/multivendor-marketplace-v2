'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  Bell, CreditCard, MessageCircle, Package, ShieldAlert, Store, Star,
  TrendingUp, Truck, BadgeCheck, Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
} from '@/lib/actions/notification.actions'

const ICONS: Record<string, typeof Bell> = {
  message: MessageCircle,
  order_placed: Package,
  new_order: Package,
  order_paid: CreditCard,
  ecocash_pending: CreditCard,
  ecocash_to_confirm: CreditCard,
  order_processing: Package,
  order_shipped: Truck,
  order_delivered: Truck,
  payout_owed: Wallet,
  payout_sent: Wallet,
  dispute: ShieldAlert,
  store: Store,
  new_vendor: Store,
  whatsapp_verified: BadgeCheck,
  verification: BadgeCheck,
  verification_submitted: BadgeCheck,
  review: Star,
  stock: Package,
  boost: TrendingUp,
  boost_ending: TrendingUp,
  boost_ended: TrendingUp,
  boost_reference: TrendingUp,
}

function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hr ago`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d} day${d > 1 ? 's' : ''} ago`
  return new Date(iso).toLocaleDateString()
}

export default function NotificationList({ initialItems }: { initialItems: NotificationItem[] }) {
  const router = useRouter()
  const [items, setItems] = useState(initialItems)
  const unread = items.filter((n) => !n.read).length

  const changed = () => window.dispatchEvent(new Event('notifications-changed'))

  const open = async (n: NotificationItem) => {
    if (!n.read) {
      setItems((xs) => xs.map((x) => (x._id === n._id ? { ...x, read: true } : x)))
      await markNotificationRead(n._id)
      changed()
    }
    if (n.link) router.push(n.link)
  }

  const markAll = async () => {
    setItems((xs) => xs.map((x) => ({ ...x, read: true })))
    await markAllNotificationsRead()
    changed()
  }

  return (
    <>
      <div className='flex items-center justify-between py-4'>
        <h1 className='h1-bold'>
          Notifications
          {unread > 0 && (
            <span className='ml-2 align-middle text-sm font-bold rounded-full bg-red-600 text-white px-2 py-0.5'>
              {unread} new
            </span>
          )}
        </h1>
        {unread > 0 && (
          <Button variant='outline' size='sm' className='rounded-full' onClick={markAll}>
            Mark all read
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <div className='text-center text-muted-foreground py-16 border rounded-lg'>
          <Bell className='w-10 h-10 mx-auto mb-3 opacity-40' />
          <p>You&apos;re all caught up.</p>
          <p className='text-sm'>Order updates, messages and reports will show up here.</p>
        </div>
      ) : (
        <ul className='border rounded-lg divide-y overflow-hidden'>
          {items.map((n) => {
            const Icon = ICONS[n.type] || Bell
            return (
              <li key={n._id}>
                <button
                  type='button'
                  onClick={() => open(n)}
                  className={cn(
                    'w-full text-left flex gap-3 p-4 hover:bg-muted/60 transition-colors',
                    !n.read && 'bg-[#006D6B]/5'
                  )}
                >
                  <span
                    className={cn(
                      'shrink-0 w-9 h-9 rounded-full flex items-center justify-center',
                      n.read ? 'bg-muted text-muted-foreground' : 'bg-[#006D6B] text-white'
                    )}
                  >
                    <Icon className='w-4 h-4' />
                  </span>
                  <span className='flex-1 min-w-0'>
                    <span className={cn('block', !n.read && 'font-semibold')}>{n.title}</span>
                    {n.body && (
                      <span className='block text-sm text-muted-foreground line-clamp-2 whitespace-pre-line'>
                        {n.body}
                      </span>
                    )}
                    <span className='block text-xs text-muted-foreground mt-1'>{timeAgo(n.createdAt)}</span>
                  </span>
                  {!n.read && <span className='shrink-0 mt-2 w-2.5 h-2.5 rounded-full bg-red-600' aria-label='Unread' />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
