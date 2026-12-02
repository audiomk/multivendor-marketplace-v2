'use client'
import { useEffect, useMemo, useState } from 'react'

type Item = { id: string; text: string }
type Section = { title: string; note?: string; items: Item[] }

const SECTIONS: Section[] = [
  {
    title: '1. Sign up and sign in',
    items: [
      { id: 'su-form', text: 'Open Sign Up. You can type in every box and the keyboard appears.' },
      { id: 'su-show', text: 'Tap the eye icon: you can show and hide your password.' },
      { id: 'su-email', text: 'Type your email with a capital letter or a space at the end. It is still accepted.' },
      { id: 'su-create', text: 'Create your account. You land back on the site, signed in.' },
      { id: 'su-google', text: 'Try "Continue with Google" (with a different account if you can). It signs you in.' },
      { id: 'si-out', text: 'Sign out, then sign in again with your email and password.' },
      { id: 'si-forgot', text: 'Use "Forgot password?" and check the reset email arrives.' },
    ],
  },
  {
    title: '2. Browsing and searching',
    items: [
      { id: 'br-home', text: 'The home page loads quickly and the pictures show.' },
      { id: 'br-cat', text: 'Open a category and scroll the products.' },
      { id: 'br-search', text: 'Search for a product by name. The suggestions and results make sense.' },
      { id: 'br-product', text: 'Open a product: photos, price, colour/size and description all show.' },
      { id: 'br-lang', text: 'Change the language or the dark/light mode. Text stays readable.' },
    ],
  },
  {
    title: '3. Cart',
    note: 'Your cart belongs to your account: it follows you when you sign in, and clears when you sign out.',
    items: [
      { id: 'ct-guest', text: 'While signed OUT, add a product to the cart. The cart count goes up.' },
      { id: 'ct-merge', text: 'Now sign in. The item you added is still in your cart.' },
      { id: 'ct-qty', text: 'Change the quantity and remove an item. The totals update.' },
      { id: 'ct-out', text: 'Sign out. The cart is empty (so the next person on a shared phone cannot see it).' },
      { id: 'ct-back', text: 'Sign in again. Your items come back.' },
      { id: 'ct-device', text: 'Sign in on a second phone or browser. The same cart is there.' },
    ],
  },
  {
    title: '4. Wishlist',
    items: [
      { id: 'wl-add', text: 'Tap the heart on a product. It is saved to your Wishlist.' },
      { id: 'wl-remove', text: 'Remove it from the Wishlist again.' },
    ],
  },
  {
    title: '5. Checkout and paying',
    note: 'Choose the payment methods you can try. Please do not pay more than you are happy with.',
    items: [
      { id: 'co-address', text: 'Go to checkout and fill in a delivery address. It saves and shows your delivery options.' },
      { id: 'co-total', text: 'The prices and the total look right.' },
      { id: 'co-cod', text: 'Place an order with Cash On Delivery. You get an order page.' },
      { id: 'co-paynow', text: 'Place an order with Paynow. It takes you to Paynow and back.' },
      { id: 'co-ecocash', text: 'Place an order with EcoCash. The EcoCash number and the amount are shown clearly.' },
      { id: 'co-email', text: 'You receive an order email.' },
    ],
  },
  {
    title: '6. Your orders and the seller',
    items: [
      { id: 'or-list', text: 'Open Your Orders. Your order is there with the right items and status.' },
      { id: 'or-whatsapp', text: 'On the order page, tap "Message on WhatsApp" for the seller (if shown).' },
      { id: 'or-chat', text: 'On a product, send the seller a message in the site chat. You can see the reply later.' },
      { id: 'or-dispute', text: 'Open a dispute on an order (only if you have a real reason) and check it saves.' },
    ],
  },
  {
    title: '7. Help and information',
    items: [
      { id: 'hp-pages', text: 'Open About Us, Contact Us, Privacy and Returns. They read properly with real details.' },
      { id: 'hp-ai', text: 'Tap the chat bubble and ask the assistant a question (it may say it is not ready yet).' },
      { id: 'hp-install', text: 'On your phone, add the site to your home screen (or tap Install if it offers).' },
    ],
  },
  {
    title: '8. For sellers',
    note: 'Only if you plan to sell. Use a test product.',
    items: [
      { id: 'sl-become', text: 'Tap Become a Vendor, fill in your store, and you reach your seller dashboard.' },
      { id: 'sl-wa', text: 'Add your WhatsApp number in your store settings.' },
      { id: 'sl-product', text: 'Add a product with photos, a price and stock. It appears on the site.' },
      { id: 'sl-edit', text: 'Edit the product, then unpublish or delete it.' },
      { id: 'sl-order', text: 'When an order comes in you get an alert, and you can change its status.' },
      { id: 'sl-store', text: 'Open your public store page. It looks right.' },
    ],
  },
]

type State = Record<string, 'ok' | 'bad'>
const KEY = 'beta-checklist-v1'

export default function Checklist() {
  const [state, setState] = useState<State>({})
  const [notes, setNotes] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
      setState(saved.state ?? {})
      setNotes(saved.notes ?? '')
    } catch {}
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ state, notes }))
    } catch {}
  }, [state, notes])

  const all = useMemo(() => SECTIONS.flatMap((s) => s.items), [])
  const done = all.filter((i) => state[i.id]).length
  const failed = all.filter((i) => state[i.id] === 'bad')

  const cycle = (id: string) =>
    setState((s) => {
      const next = { ...s }
      if (!s[id]) next[id] = 'ok'
      else if (s[id] === 'ok') next[id] = 'bad'
      else delete next[id]
      return next
    })

  const copyReport = async () => {
    const lines = [
      `Indaba Cart test report (${done}/${all.length} checked)`,
      `Phone/browser: ${navigator.userAgent}`,
      '',
      failed.length ? "DIDN'T WORK:" : 'Everything I tried worked.',
      ...failed.map((i) => `- ${i.text}`),
      '',
      `Not tried: ${all.filter((i) => !state[i.id]).length}`,
      notes ? `\nNotes: ${notes}` : '',
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copy your report:', lines.join('\n'))
    }
  }

  return (
    <div className='mt-6 space-y-6'>
      <div className='sticky top-0 z-10 -mx-4 px-4 py-2 bg-background/95 backdrop-blur border-b text-sm flex items-center justify-between'>
        <span>
          <b>{done}</b> of {all.length} checked
          {failed.length > 0 && <span className='text-red-600'> &middot; {failed.length} problem{failed.length > 1 ? 's' : ''}</span>}
        </span>
        <button
          onClick={copyReport}
          className='rounded-md px-3 py-1.5 text-white text-xs font-semibold'
          style={{ background: '#006D6B' }}
        >
          {copied ? 'Copied!' : 'Copy my report'}
        </button>
      </div>

      {SECTIONS.map((s) => (
        <section key={s.title}>
          <h2 className='font-semibold text-lg'>{s.title}</h2>
          {s.note && <p className='text-xs text-muted-foreground mt-1'>{s.note}</p>}
          <ul className='mt-3 space-y-2'>
            {s.items.map((i) => {
              const v = state[i.id]
              return (
                <li key={i.id}>
                  <button
                    onClick={() => cycle(i.id)}
                    className={`w-full flex items-start gap-3 text-left rounded-lg border p-3 text-sm ${
                      v === 'ok'
                        ? 'border-green-500 bg-green-50 dark:bg-green-950/30'
                        : v === 'bad'
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                          : 'border-border'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-bold ${
                        v === 'ok'
                          ? 'bg-green-600 border-green-600 text-white'
                          : v === 'bad'
                            ? 'bg-red-600 border-red-600 text-white'
                            : 'border-muted-foreground'
                      }`}
                      aria-hidden
                    >
                      {v === 'ok' ? '✓' : v === 'bad' ? '✕' : ''}
                    </span>
                    <span>
                      {i.text}
                      <span className='sr-only'>
                        {v === 'ok' ? ' (worked)' : v === 'bad' ? " (didn't work)" : ' (not tried)'}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <section>
        <h2 className='font-semibold text-lg'>Anything else?</h2>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          placeholder="What confused you? What was slow? What phone did you use?"
          className='mt-2 w-full rounded-md border bg-transparent p-3 text-base md:text-sm'
        />
      </section>

      <button
        onClick={copyReport}
        className='w-full rounded-md py-3 text-white font-semibold'
        style={{ background: '#006D6B' }}
      >
        {copied ? 'Copied! Now paste it to us on WhatsApp' : 'Copy my report'}
      </button>
    </div>
  )
}
