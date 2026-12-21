'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'

export default function PaynowForm({ orderId }: { orderId: string }) {
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()

  const handlePay = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/paynow/initiate', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ orderId }),
      })
      const data = await res.json()
      if (!data.success || !data.redirectUrl) {
        throw new Error(data.error || 'Payment failed')
      }
      // Leave the button busy while the browser moves to Paynow.
      window.location.href = data.redirectUrl
    } catch (err) {
      toast({
        description: err instanceof Error ? err.message : 'Payment failed',
        variant: 'destructive',
      })
      setLoading(false)
    }
  }

  return (
    <div className='space-y-2'>
      <Button
        onClick={handlePay}
        disabled={loading}
        className='w-full bg-[#006D6B] hover:bg-[#005956] text-white font-bold'
      >
        {loading ? 'Opening Paynow…' : 'Pay with Paynow →'}
      </Button>
      <p className='text-xs text-center text-muted-foreground'>
        You choose EcoCash, OneMoney or card on Paynow&apos;s secure page.
      </p>
    </div>
  )
}
