import { connectToDatabase } from '@/lib/db'
import { confirmPaynowPayment } from '@/lib/paynow-confirm'

// Paynow calls this server-to-server when a transaction changes.
export async function POST(req: Request) {
  try {
    const body    = await req.text()
    const pollUrl = new URLSearchParams(body).get('pollurl') || ''
    if (!pollUrl) return new Response('Missing pollurl', { status: 400 })

    await connectToDatabase()
    await confirmPaynowPayment(pollUrl)

    return new Response('OK', { status: 200 })
  } catch (err) {
    console.error('Paynow result error:', err)
    return new Response('Error', { status: 500 })
  }
}
