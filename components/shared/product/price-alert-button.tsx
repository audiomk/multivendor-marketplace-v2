'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, BellRing } from 'lucide-react'
import { toggleWishlist } from '@/lib/actions/wishlist.actions'
import { useToast } from '@/hooks/use-toast'

// Saving a product to the wishlist is what subscribes you to its price drops.
export default function PriceAlertButton({
  productId,
  initialSaved,
}: {
  productId: string
  initialSaved: boolean
}) {
  const [saved, setSaved] = useState(initialSaved)
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const handleClick = async () => {
    setLoading(true)
    const res = await toggleWishlist(productId)
    setLoading(false)
    if (!res.success) {
      if (res.message === 'Not logged in') {
        toast({ description: 'Sign in to get price alerts' })
        router.push('/sign-in')
      } else {
        toast({ description: res.message, variant: 'destructive' })
      }
      return
    }
    setSaved(res.inWishlist!)
    toast({
      description: res.inWishlist
        ? 'Saved to your wishlist. We will tell you if the price drops.'
        : 'Removed from your wishlist. No more price alerts for this item.',
    })
    router.refresh()
  }

  const Icon = saved ? BellRing : Bell
  return (
    <button
      type='button'
      onClick={handleClick}
      disabled={loading}
      aria-pressed={saved}
      className='inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-60'
    >
      <Icon className={saved ? 'w-4 h-4 text-[#006D6B]' : 'w-4 h-4'} />
      {saved ? 'Price alert on' : 'Tell me if the price drops'}
    </button>
  )
}
