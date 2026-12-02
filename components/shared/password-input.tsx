'use client'
import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'

// Password field with a show/hide toggle. On a phone you can't see what
// you're typing, and a mistyped password (especially with a "confirm"
// field) is one of the most common reasons sign-ups fail.
const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.ComponentProps<'input'>, 'type'>
>(({ className, ...props }, ref) => {
  const [visible, setVisible] = React.useState(false)
  return (
    <div className='relative'>
      <Input
        ref={ref}
        type={visible ? 'text' : 'password'}
        autoCapitalize='none'
        autoCorrect='off'
        spellCheck={false}
        className={`pr-11 ${className ?? ''}`}
        {...props}
      />
      <button
        type='button'
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className='absolute right-0 top-0 h-9 w-11 flex items-center justify-center text-muted-foreground'
      >
        {visible ? <EyeOff className='h-4 w-4' /> : <Eye className='h-4 w-4' />}
      </button>
    </div>
  )
})
PasswordInput.displayName = 'PasswordInput'

export default PasswordInput
