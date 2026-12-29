import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { safeCallbackUrl } from '@/lib/utils'

import { auth } from '@/auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import SignUpForm from './signup-form'
import { GoogleSignInForm } from '../sign-in/google-signin-form'
import SeparatorWithOr from '@/components/shared/separator-or'

export const metadata: Metadata = {
  title: 'Sign Up',
}

export default async function SignUpPage(props: {
  searchParams: Promise<{
    callbackUrl: string
  }>
}) {
  const searchParams = await props.searchParams

  const { callbackUrl } = searchParams

  const session = await auth()
  if (session) {
    return redirect(safeCallbackUrl(callbackUrl))
  }

  return (
    <div className='w-full'>
      <Card>
        <CardHeader>
          <CardTitle className='text-2xl'>Create account</CardTitle>
        </CardHeader>
        <CardContent>
          {/* Fastest path on a phone: no typing at all. */}
          <GoogleSignInForm label='Continue with Google' />
          <SeparatorWithOr />
          <SignUpForm />
        </CardContent>
      </Card>
    </div>
  )
}
