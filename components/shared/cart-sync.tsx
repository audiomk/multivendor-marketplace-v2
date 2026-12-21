'use client'
import { useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'
import useCartStore from '@/hooks/use-cart-store'
import { saveMyCart, syncCartOnLogin } from '@/lib/actions/cart.actions'

// Keeps the shopping cart tied to the account:
//  - sign in  -> merge the guest cart into the cart saved on the account
//  - signed in -> save changes (debounced) so the cart follows you to any device
//  - sign out -> clear the cart on this device (shared phones/computers)
// localStorage key records whose cart is currently on this device.
const OWNER_KEY = 'cart-owner'

const read = (k: string) => {
  try { return localStorage.getItem(k) } catch { return null }
}
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k)
    else localStorage.setItem(k, v)
  } catch {}
}

export default function CartSync() {
  const { status, data } = useSession()
  const userId = data?.user?.id
  const items = useCartStore((s) => s.cart.items)
  const ready = useRef(false)

  useEffect(() => {
    if (status === 'loading') return

    if (status === 'unauthenticated') {
      ready.current = false
      if (read(OWNER_KEY)) {
        // Full reset, not just the items: the saved delivery address (name,
        // phone, street) must not be left for the next person either.
        useCartStore.getState().init()
        write(OWNER_KEY, null)
      }
      return
    }

    if (!userId) return
    let cancelled = false
    ;(async () => {
      const owner = read(OWNER_KEY)
      const local = useCartStore.getState().cart.items
      const toRef = (i: (typeof local)[number]) => ({
        product: i.product, quantity: i.quantity, color: i.color, size: i.size,
      })
      if (owner === userId && local.length > 0) {
        // Same account continuing on this device: local copy is current.
        ready.current = true
        return
      }
      // Fresh sign-in (merge guest items) or empty local cart (pull saved one).
      // A different account's leftovers are never merged in.
      const guest = owner && owner !== userId ? [] : local.map(toRef)
      const res = await syncCartOnLogin(guest)
      if (cancelled || !res.success) return
      await useCartStore.getState().setItems(res.items)
      write(OWNER_KEY, userId)
      ready.current = true
    })()
    return () => { cancelled = true }
  }, [status, userId])

  useEffect(() => {
    if (!ready.current || status !== 'authenticated') return
    const t = setTimeout(() => {
      saveMyCart(
        items.map((i) => ({ product: i.product, quantity: i.quantity, color: i.color, size: i.size }))
      )
    }, 700)
    return () => clearTimeout(t)
  }, [items, status])

  return null
}
