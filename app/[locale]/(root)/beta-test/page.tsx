import { Metadata } from 'next'
import Checklist from './checklist'

// Shared with beta testers by link only — kept out of search results.
export const metadata: Metadata = {
  title: 'Beta Test Checklist',
  robots: { index: false, follow: false },
}

export default function BetaTestPage() {
  return (
    <div className='max-w-2xl mx-auto px-4 py-8'>
      <h1 className='text-2xl font-bold' style={{ color: '#006D6B' }}>
        Help us test Indaba Cart
      </h1>
      <p className='mt-2 text-sm text-muted-foreground'>
        Thank you for testing! Work through the steps below on your phone or
        computer. Tap a box once to mark it <b>worked</b>, tap again if it{' '}
        <b>didn&rsquo;t work</b>. When you&rsquo;re done, press{' '}
        <b>Copy my report</b> and send it to us on WhatsApp. Please use small
        or test orders &mdash; nothing needs to be paid for real.
      </p>
      <Checklist />
    </div>
  )
}
