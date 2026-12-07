import { Resend } from 'resend'
import PurchaseReceiptEmail from './purchase-receipt'
import { IOrder } from '@/lib/db/models/order.model'
import AskReviewOrderItemsEmail from './ask-review-order-items'
import { SENDER_EMAIL, SENDER_NAME, SUPPORT_EMAIL } from '@/lib/constants'
import VendorApprovedEmail from './vendor-approved'
import VendorNewOrderEmail from './vendor-new-order' // Ensure this template file exists in emails/
import NotificationEmail from './notification'

const resend = new Resend(process.env.RESEND_API_KEY as string)

// Resend reports failures (unverified sender domain, bad key, sandbox
// recipient limits) in the returned `error` rather than throwing, so
// without this a failed email vanishes silently. Logged to Vercel logs.
// Replies go to the support inbox — the sender address has no mailbox.
async function sendEmail(payload: Parameters<typeof resend.emails.send>[0]) {
  const res = await resend.emails.send({ replyTo: SUPPORT_EMAIL, ...payload })
  if (res.error) {
    console.error('Email failed:', payload.subject, '->', res.error.name, res.error.message)
  }
  return res
}

export const sendPurchaseReceipt = async ({ order }: { order: IOrder }) => {
  await sendEmail({
    from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
    to: (order.user as { email: string }).email,
    subject: 'Order Confirmation',
    react: <PurchaseReceiptEmail order={order} />,
  })
}

export const sendAskReviewOrderItems = async ({ order }: { order: IOrder }) => {
  const oneDayFromNow = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString()

  await sendEmail({
    from: `${SENDER_NAME} <${SENDER_EMAIL}>`,
    to: (order.user as { email: string }).email,
    subject: 'Review your order items',
    react: <AskReviewOrderItemsEmail order={order} />,
    scheduledAt: oneDayFromNow,
  })
}

export const sendVendorApprovalEmail = async ({
  vendorEmail,
  vendorName,
  storeName,
}: {
  vendorEmail: string
  vendorName:  string
  storeName:   string
}) => {
  await sendEmail({
    from:    `${SENDER_NAME} <${SENDER_EMAIL}>`,
    to:      vendorEmail,
    subject: '🎉 Your Indaba Cart store has been approved!',
    react: (
      <VendorApprovedEmail
        vendorName={vendorName}
        storeName={storeName}
        dashboardUrl={`${process.env.NEXT_PUBLIC_SERVER_URL}/vendor/overview`}
      />
    ),
  })
}

export const sendVendorNewOrder = async ({
  vendorEmail,
  order,
  vendorItems,
  vendorPayout,
}: {
  vendorEmail:  string
  order:        any
  vendorItems:  any[]
  vendorPayout: number
}) => {
  await sendEmail({
    from:    `${SENDER_NAME} <${SENDER_EMAIL}>`,
    to:      vendorEmail,
    subject: `New Order Received #${order._id.toString().slice(-6)}`,
    react: (
      <VendorNewOrderEmail
        order={order}
        vendorItems={vendorItems}
        vendorPayout={vendorPayout}
      />
    ),
  })
}

export const sendNotificationEmail = async ({
  to,
  subject,
  title,
  body,
  link,
  buttonText,
  showManageLink = true,
}: {
  to:          string
  subject:     string
  title:       string
  body:        string
  link:        string
  buttonText?: string
  showManageLink?: boolean
}) => {
  const base = process.env.NEXT_PUBLIC_SERVER_URL || ''
  await sendEmail({
    from:    `${SENDER_NAME} <${SENDER_EMAIL}>`,
    to,
    subject,
    react: (
      <NotificationEmail
        title={title}
        body={body}
        url={link.startsWith('http') ? link : `${base}${link}`}
        buttonText={buttonText}
        manageUrl={showManageLink ? `${base}/account/manage` : undefined}
      />
    ),
  })
}
