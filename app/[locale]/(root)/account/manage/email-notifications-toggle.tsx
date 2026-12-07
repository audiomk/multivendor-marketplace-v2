'use client'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { setEmailNotifications } from '@/lib/actions/notification.actions'

export default function EmailNotificationsToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial)
  const [pending, start] = useTransition()
  const { toast } = useToast()

  const toggle = () =>
    start(async () => {
      const next = !on
      const res = await setEmailNotifications(next)
      if (!res.success) {
        toast({ variant: 'destructive', description: res.message })
        return
      }
      setOn(next)
      toast({ description: res.message })
    })

  return (
    <div className='flex justify-between items-center flex-wrap gap-2 w-full'>
      <div>
        <h3 className='font-bold'>Email me about orders and messages</h3>
        <p className='text-sm text-muted-foreground'>
          {on
            ? 'On. You also see everything under the bell on the site.'
            : 'Off. You still get receipts and see everything under the bell.'}
        </p>
      </div>
      <Button
        className='rounded-full w-32'
        variant={on ? 'outline' : 'default'}
        disabled={pending}
        onClick={toggle}
      >
        {on ? 'Turn off' : 'Turn on'}
      </Button>
    </div>
  )
}
