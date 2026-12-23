import { MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

// A plain link, so it opens WhatsApp in one tap.
export default function WhatsAppButton({
  query,
  label = 'WhatsApp seller',
  className,
}: {
  query: Record<string, string>
  label?: string
  className?: string
}) {
  return (
    <a
      href={`/api/whatsapp?${new URLSearchParams(query)}`}
      target='_blank'
      rel='nofollow noopener noreferrer'
      className={cn(
        'inline-flex w-fit items-center gap-2 rounded-full bg-[#1f8f4e] px-4 py-2 text-sm font-semibold text-white hover:bg-[#197a42]',
        className
      )}
    >
      <MessageCircle className='w-4 h-4' />
      {label}
    </a>
  )
}
