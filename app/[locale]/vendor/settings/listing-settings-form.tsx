'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { updateVendorListingSettings } from '@/lib/actions/vendor.actions'
import { ZIM_CITIES } from '@/lib/constants'

export default function ListingSettingsForm({
  currentCity,
  currentShowWhatsApp,
  numberVerified,
}: {
  currentCity: string
  currentShowWhatsApp: boolean
  numberVerified: boolean
}) {
  const [city, setCity] = useState(currentCity)
  const [showWhatsApp, setShowWhatsApp] = useState(currentShowWhatsApp)
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const save = async () => {
    setSaving(true)
    const res = await updateVendorListingSettings({ city, showWhatsApp })
    setSaving(false)
    toast({ description: res.message, variant: res.success ? undefined : 'destructive' })
    if (res.success) router.refresh()
  }

  return (
    <div className='space-y-4 text-sm'>
      <div className='space-y-1'>
        <Label htmlFor='city'>Your city or town</Label>
        <select
          id='city'
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className='w-full rounded-md border bg-background px-3 py-2'
        >
          <option value=''>Do not show</option>
          {ZIM_CITIES.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <label className='flex items-start gap-2'>
        <input
          type='checkbox'
          className='mt-1'
          checked={showWhatsApp}
          onChange={(e) => setShowWhatsApp(e.target.checked)}
        />
        <span>
          <span className='font-medium'>Show a WhatsApp button on my listings</span>
          <span className='block text-muted-foreground'>
            Anyone visiting can message you, and will see your number.
            {!numberVerified && ' The button appears once your number is verified.'}
          </span>
        </span>
      </label>

      <Button onClick={save} disabled={saving}>
        {saving ? 'Saving...' : 'Save'}
      </Button>
    </div>
  )
}
