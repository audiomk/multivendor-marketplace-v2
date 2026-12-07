'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { getMyNotificationCount } from '@/lib/actions/notification.actions'

const POLL_MS = 30_000

// Header bell with an unread count. Refreshes on navigation, when the tab
// regains focus, and every 30s while visible (layouts don't re-render on
// client navigation, so it has to fetch for itself).
export default function NotificationBell({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname()
  const [count, setCount] = useState(0)

  const refresh = useCallback(() => {
    if (!signedIn) return
    getMyNotificationCount().then(setCount).catch(() => {})
  }, [signedIn])

  useEffect(() => { refresh() }, [pathname, refresh])
  useEffect(() => {
    if (!signedIn) return
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, POLL_MS)
    const onFocus = () => refresh()
    const onChange = () => refresh()
    window.addEventListener('focus', onFocus)
    window.addEventListener('notifications-changed', onChange)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('notifications-changed', onChange)
    }
  }, [refresh, signedIn])

  return (
    <Link
      href='/account/notifications'
      aria-label={count > 0 ? `Notifications (${count} unread)` : 'Notifications'}
      className='header-button relative p-2 hover:text-[#FABB02] transition-colors'
    >
      <Bell className='w-5 h-5' />
      {count > 0 && (
        <span className='absolute top-0.5 right-0 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-[18px] text-center shadow'>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}
