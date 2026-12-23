import { MapPin } from 'lucide-react'
import { CONDITION_LABELS } from '@/lib/constants'
import { cn } from '@/lib/utils'

export default function ProductLabels({
  condition,
  city,
  className,
}: {
  condition?: string
  city?: string
  className?: string
}) {
  const label = condition ? CONDITION_LABELS[condition] : undefined
  if (!label && !city) return null
  return (
    <div className={cn('flex flex-wrap gap-1.5 text-xs font-medium', className)}>
      {label && <span className='rounded-full bg-muted px-2 py-0.5'>{label}</span>}
      {city && (
        <span className='inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5'>
          <MapPin className='w-3 h-3' />
          {city}
        </span>
      )}
    </div>
  )
}
