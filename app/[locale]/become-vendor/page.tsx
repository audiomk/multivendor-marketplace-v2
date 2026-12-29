'use client'
import { useState } from 'react'
import { applyToBeVendor } from '@/lib/actions/vendor.actions'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { toSlug } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription
} from '@/components/ui/card'

export default function BecomeVendorPage() {
  const { update, status } = useSession()
  const [form, setForm] = useState({ storeName: '', storeSlug: '', bio: '' })
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')
  // The store address follows the name until the seller edits it.
  const [slugEdited, setSlugEdited] = useState(false)

  const handleSubmit = async () => {
    setLoading(true)
    setError('')
    const result = await applyToBeVendor(form)
    // Someone who applied earlier but got bounced back here (their login
    // cookie still said "buyer") already has a store — refresh their
    // session and send them in instead of showing a dead-end error.
    const alreadyVendor = result.message === 'You already have a vendor account'
    if (!result.success && !alreadyVendor) {
      setError(result.message || 'Something went wrong')
      setLoading(false)
      return
    }
    // The object matters: update() with no argument never re-reads the
    // database, so the cookie would keep the old buyer role.
    await update({ refresh: true })
    window.location.href = alreadyVendor ? '/vendor/overview' : '/vendor/products/bulk'
  }

  return (
    <div className='max-w-lg mx-auto py-12 px-4'>
      <Card>
        <CardHeader>
          <CardTitle className='text-2xl' style={{ color: '#006D6B' }}>
            Become a Vendor
          </CardTitle>
          <CardDescription>
            Free to open, with no commission at the moment. Add your photos and
            prices, then share your store link with your customers.
          </CardDescription>
        </CardHeader>
        {status === 'unauthenticated' ? (
          <CardContent className='space-y-3'>
            <Button asChild className='w-full'>
              <Link href='/sign-up?callbackUrl=/become-vendor'>Create a free account</Link>
            </Button>
            <Button asChild variant='outline' className='w-full'>
              <Link href='/sign-in?callbackUrl=/become-vendor'>I already have an account</Link>
            </Button>
          </CardContent>
        ) : (
        <CardContent className='space-y-4'>
          {error && (
            <p className='bg-red-50 text-red-600 px-4 py-2 rounded text-sm'>
              {error}
            </p>
          )}
          <div className='space-y-1'>
            <Label>Store Name</Label>
            <Input
              value={form.storeName}
              onChange={e => setForm({
                ...form,
                storeName: e.target.value,
                storeSlug: slugEdited ? form.storeSlug : toSlug(e.target.value),
              })}
              placeholder="Bob's Electronics"
            />
          </div>
          <div className='space-y-1'>
            <Label>Store URL</Label>
            <div className='flex items-center border rounded-md overflow-hidden'>
              <span className='bg-muted px-3 py-2 text-sm text-muted-foreground'>
                /store/
              </span>
              <Input
                className='border-0 rounded-none'
                value={form.storeSlug}
                onChange={e => {
                  setSlugEdited(true)
                  setForm({
                    ...form,
                    storeSlug: e.target.value
                      .toLowerCase()
                      .replace(/\s+/g, '-')
                      .replace(/[^a-z0-9-]/g, '')
                  })
                }}
                placeholder='bobs-electronics'
              />
            </div>
          </div>
          <div className='space-y-1'>
            <Label>About your store (optional)</Label>
            <textarea
              value={form.bio}
              onChange={e => setForm({ ...form, bio: e.target.value })}
              placeholder='Tell customers about your store...'
              rows={3}
              className='w-full border rounded-md px-3 py-2 text-sm
                         outline-none focus:ring-2 focus:ring-[#006D6B]
                         resize-none'
            />
          </div>
          <Button
            className='w-full'
            onClick={handleSubmit}
            disabled={loading || !form.storeName || !form.storeSlug}
          >
            {loading ? 'Opening...' : 'Open my store'}
          </Button>
        </CardContent>
        )}
      </Card>
    </div>
  )
}