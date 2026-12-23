import { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Seller guides',
  description: 'How to list, share and sell your products on Indaba Cart.',
}

const guides = [
  {
    id: 'listings',
    title: 'Make listings that sell',
    tips: [
      'Use daylight and a plain background. Show the real item you are selling, from more than one side.',
      'Put what it is first in the name: brand, item, then size or model.',
      'In the description, say what is included, the measurements and any marks or faults.',
      'Choose New or Used honestly. Buyers return items that are not what the listing said.',
      'Keep the price and the stock count up to date, so nobody orders something you no longer have.',
    ],
  },
  {
    id: 'sharing',
    title: 'Share your store',
    tips: [
      'Your store has its own web address: open your store page and copy the link.',
      'Post it on your WhatsApp status and in groups that allow selling.',
      'Share the link to one product when someone asks about it, so they can order straight away.',
      'Lower a price when you can. People who saved the item are told automatically.',
    ],
  },
  {
    id: 'messages',
    title: 'Reply fast',
    tips: [
      'Verify your WhatsApp number in Vendor Settings, then switch on the WhatsApp button for your listings.',
      'Add your city, so buyers know how close you are.',
      'Answer messages the same day. A quick, clear reply is often what closes the sale.',
    ],
  },
  {
    id: 'orders',
    title: 'Deliver and get paid',
    tips: [
      'Check Vendor Orders every day and pack items as soon as an order comes in.',
      'Deliver on the date the buyer was shown. If you cannot, tell them before that day.',
      'Online payments are collected by Indaba Cart and paid out to you. Track them under Earnings.',
    ],
  },
  {
    id: 'safety',
    title: 'Stay safe',
    tips: [
      'Do not send goods because of a payment screenshot. Check the order shows as paid.',
      'Never share a verification code or password with anyone, including someone claiming to be from Indaba Cart.',
      'Keep arrangements in the order or your messages, so there is a record if something goes wrong.',
    ],
  },
]

export default function SellGuidePage() {
  return (
    <article className='mx-auto max-w-2xl p-4'>
      <h1 className='h1-bold mb-2'>Seller guides</h1>
      <p className='mb-6 text-muted-foreground'>
        Short, practical tips for selling on Indaba Cart. Not selling yet?{' '}
        <Link className='underline' href='/become-vendor'>
          Open your store
        </Link>
        .
      </p>
      {guides.map((guide) => (
        <section key={guide.id} id={guide.id} className='mb-6'>
          <h2 className='mb-2 text-lg font-bold'>{guide.title}</h2>
          <ul className='list-disc space-y-1 pl-5'>
            {guide.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  )
}
