import { notFound } from 'next/navigation'
import React from 'react'

import { auth } from '@/auth'
import { getOrderById } from '@/lib/actions/order.actions'
import OrderDetailsForm from '@/components/shared/order/order-details-form'
import Link from 'next/link'
import { formatId } from '@/lib/utils'
import WhatsAppButton from '@/components/shared/whatsapp-button'
import { getWhatsAppSellerIds } from '@/lib/whatsapp-contact'

export async function generateMetadata(props: {
  params: Promise<{ id: string }>
}) {
  const params = await props.params

  return {
    title: `Order ${formatId(params.id)}`,
  }
}

export default async function OrderDetailsPage(props: {
  params: Promise<{
    id: string
  }>
}) {
  const params = await props.params

  const { id } = params

  const order = await getOrderById(id)
  if (!order) notFound()

  const session = await auth()
  const isBuyer = String((order as any).user?._id ?? order.user) === session?.user?.id

  // The buyer can message each seller in this order who has WhatsApp switched on.
  const sellers: { id: string; name: string }[] = isBuyer
    ? ((order as any).vendorOrders ?? []).map((vo: any) => ({
        id: String(vo.vendorId?._id ?? vo.vendorId),
        name: vo.vendorId?.vendorProfile?.storeName || 'the seller',
      }))
    : []
  const reachable = await getWhatsAppSellerIds(sellers.map((s) => s.id))

  return (
    <>
      <div className='flex gap-2'>
        <Link href='/account'>Your Account</Link>
        <span>›</span>
        <Link href='/account/orders'>Your Orders</Link>
        <span>›</span>
        <span>Order {formatId(order._id)}</span>
      </div>
      <h1 className='h1-bold py-4'>Order {formatId(order._id)}</h1>
      <OrderDetailsForm
        order={order}
        isAdmin={session?.user?.role === 'Admin' || false}
        isBuyer={isBuyer}
      />
      {reachable.size > 0 && (
        <div className='mt-4 flex flex-wrap items-center gap-2'>
          {sellers
            .filter((s) => reachable.has(s.id))
            .map((s) => (
              <WhatsAppButton
                key={s.id}
                query={{ order: String(order._id), seller: s.id }}
                label={`WhatsApp ${s.name}`}
              />
            ))}
        </div>
      )}
    </>
  )
}
