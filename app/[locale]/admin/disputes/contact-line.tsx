import { MessageCircle, Phone } from 'lucide-react'
import { buildWhatsAppLink, formatWhatsAppNumber } from '@/lib/whatsapp'

// Name plus one-tap call / WhatsApp, so a report can be chased straight away.
export default function ContactLine({
  role,
  name,
  email,
  phone,
  message,
}: {
  role: 'Buyer' | 'Seller'
  name: string
  email?: string
  phone?: string
  message: string
}) {
  return (
    <div className='flex items-center gap-x-3 gap-y-1 flex-wrap text-sm'>
      <span className='w-12 text-xs text-muted-foreground'>{role}</span>
      <span className='font-medium'>{name}</span>
      {phone ? (
        <>
          <a
            href={`tel:+${formatWhatsAppNumber(phone)}`}
            className='inline-flex items-center gap-1 underline'
          >
            <Phone className='w-3.5 h-3.5' />
            {phone}
          </a>
          <a
            href={buildWhatsAppLink(phone, message)}
            target='_blank'
            rel='noopener noreferrer'
            className='inline-flex items-center gap-1 rounded-full bg-[#25D366] text-white text-xs font-bold px-2.5 py-1'
          >
            <MessageCircle className='w-3.5 h-3.5' />
            WhatsApp
          </a>
        </>
      ) : (
        <span className='text-xs text-muted-foreground'>no phone number</span>
      )}
      {email && (
        <a href={`mailto:${email}`} className='text-xs text-muted-foreground underline'>
          {email}
        </a>
      )}
    </div>
  )
}
