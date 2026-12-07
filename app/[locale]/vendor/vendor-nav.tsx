'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React, { useCallback, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { getVendorBadgeCounts } from '@/lib/actions/vendor.actions'

type BadgeKey = 'messages' | 'orders' | 'disputes'

const links: { title: string; href: string; badge?: BadgeKey }[] = [
  { title: 'Overview',  href: '/vendor/overview' },
  { title: 'Products',  href: '/vendor/products' },
  { title: 'Boost',     href: '/vendor/boost' },
  { title: 'Disputes',  href: '/vendor/disputes', badge: 'disputes' },
  { title: 'Messages',  href: '/vendor/messages', badge: 'messages' },
  { title: 'Orders',    href: '/vendor/orders',   badge: 'orders' },
  { title: 'Earnings',  href: '/vendor/earnings' },
  { title: 'Settings',  href: '/vendor/settings' },
  { title: 'Verification', href: '/vendor/verification' },
]

const POLL_MS = 30_000

export function VendorNav({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  const pathname = usePathname()
  const [counts, setCounts] = useState<Record<BadgeKey, number>>({
    messages: 0, orders: 0, disputes: 0,
  })

  const refresh = useCallback(() => {
    getVendorBadgeCounts().then(setCounts).catch(() => {})
  }, [])

  // Refresh on every tab change (e.g. opening a chat marks it read), when
  // the vendor returns to the browser tab, and every 30s while it's open.
  useEffect(() => { refresh() }, [pathname, refresh])
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, POLL_MS)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus) }
  }, [refresh])

  return (
    <nav
      className={cn(
        'flex items-center flex-wrap gap-x-3 gap-y-2 md:gap-4',
        className
      )}
      {...props}
    >
      {links.map((item) => {
        const n = item.badge ? counts[item.badge] : 0
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'inline-flex items-center gap-1.5',
              pathname.includes(item.href) ? '' : 'text-muted-foreground'
            )}
            aria-label={n > 0 ? `${item.title} (${n} new)` : undefined}
          >
            {item.title}
            {n > 0 && (
              <span className='min-w-5 h-5 px-1.5 rounded-full bg-[#25D366] text-white text-xs font-bold leading-5 text-center'>
                {n > 99 ? '99+' : n}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
