'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  confirmWhatsAppVerificationCode,
  sendWhatsAppVerificationCode,
  updateVendorWhatsApp,
} from '@/lib/actions/vendor.actions'
import { useToast } from '@/hooks/use-toast'
import { useRouter } from 'next/navigation'

export default function WhatsAppForm({
  currentNumber,
  isVerified,
  codeVerification,
}: {
  currentNumber: string
  isVerified: boolean
  // True once the WhatsApp Business API is set up: vendors verify
  // themselves with a code. Otherwise an admin verifies manually.
  codeVerification: boolean
}) {
  const [number, setNumber] = useState(currentNumber)
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [busy, setBusy] = useState<'save' | 'send' | 'verify' | null>(null)
  const { toast } = useToast()
  const router = useRouter()

  const say = (res: { success: boolean; message?: string }) =>
    toast({ description: res.message, variant: res.success ? 'default' : 'destructive' })

  const handleSave = async () => {
    setBusy('save')
    const res = await updateVendorWhatsApp(number)
    setBusy(null)
    say(res)
    if (res.success) {
      setCodeSent(false)
      setCode('')
      router.refresh()
    }
  }

  const handleSend = async () => {
    setBusy('send')
    const res = await sendWhatsAppVerificationCode()
    setBusy(null)
    say(res)
    if (res.success) setCodeSent(true)
  }

  const handleVerify = async () => {
    setBusy('verify')
    const res = await confirmWhatsAppVerificationCode(code)
    setBusy(null)
    say(res)
    if (res.success) router.refresh()
  }

  const unsavedChange = number.trim() !== currentNumber.trim()
  const canVerifyByCode = codeVerification && !!currentNumber && !isVerified && !unsavedChange

  return (
    <div className='space-y-3'>
      {currentNumber && (
        <div className='flex items-center gap-2 text-sm'>
          <div className={`w-2.5 h-2.5 rounded-full ${isVerified ? 'bg-green-500' : 'bg-yellow-500'}`} />
          <span>
            {isVerified
              ? 'Verified — you’ll get order alerts here'
              : codeVerification
                ? 'Not verified yet — send yourself a code below'
                : 'Pending verification — we’ll confirm this number with you'}
          </span>
        </div>
      )}
      <div className='flex gap-2'>
        <Input
          type='tel'
          placeholder='07XXXXXXXX'
          value={number}
          onChange={(e) => setNumber(e.target.value)}
        />
        <Button
          onClick={handleSave}
          disabled={!!busy || !number.trim() || !unsavedChange}
          className='shrink-0'
        >
          {busy === 'save' ? 'Saving…' : 'Save'}
        </Button>
      </div>

      {canVerifyByCode && (
        <div className='rounded-lg border p-3 space-y-2 bg-[#25D366]/5'>
          {!codeSent ? (
            <div className='flex items-center justify-between gap-2 flex-wrap'>
              <p className='text-sm'>We’ll send a 6-digit code to this number on WhatsApp.</p>
              <Button
                onClick={handleSend}
                disabled={!!busy}
                className='shrink-0 bg-[#25D366] hover:bg-[#1ebe5b] text-white'
              >
                {busy === 'send' ? 'Sending…' : 'Send code'}
              </Button>
            </div>
          ) : (
            <>
              <p className='text-sm'>Enter the code we sent to your WhatsApp:</p>
              <div className='flex gap-2'>
                <Input
                  inputMode='numeric'
                  autoComplete='one-time-code'
                  maxLength={6}
                  placeholder='123456'
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className='tracking-[0.4em] font-mono text-lg max-w-[12rem]'
                />
                <Button
                  onClick={handleVerify}
                  disabled={!!busy || code.length !== 6}
                  className='shrink-0'
                >
                  {busy === 'verify' ? 'Checking…' : 'Verify'}
                </Button>
              </div>
              <button
                type='button'
                onClick={handleSend}
                disabled={!!busy}
                className='text-xs underline text-muted-foreground'
              >
                Didn’t get it? Send again
              </button>
            </>
          )}
        </div>
      )}

      <p className='text-xs text-muted-foreground'>
        We message this number directly when you get an order — much faster
        than checking a group chat.
      </p>
    </div>
  )
}
