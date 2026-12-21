'use client'
import { signOut } from 'next-auth/react'
import { Button } from '@/components/ui/button'

// Signs out from the browser so the page fully reloads afterwards. A server
// action sign-out only soft-navigates, leaving the old session (and cart) on
// screen until a manual refresh.
export default function SignOutButton({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <Button
      type='button'
      variant='ghost'
      className={className}
      onClick={() => signOut({ redirectTo: '/' })}
    >
      {children}
    </Button>
  )
}
