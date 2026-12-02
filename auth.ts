import { MongoDBAdapter } from '@auth/mongodb-adapter'
import Google from 'next-auth/providers/google'
import bcrypt from 'bcryptjs'
import CredentialsProvider from 'next-auth/providers/credentials'
import { connectToDatabase } from './lib/db'
import client from './lib/db/client'
import User from './lib/db/models/user.model'
import NextAuth, { type DefaultSession } from 'next-auth'
import authConfig from './auth.config'
import { checkRateLimit } from './lib/rate-limit'

declare module 'next-auth' {
  interface Session {
    user: {
      role: string
      vendorProfile?: {
        storeName: string
        storeSlug: string
        isApproved: boolean
        stripeAccountId: string
        commission: number
      } | null
    } & DefaultSession['user']
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  pages: {
    signIn: '/sign-in',
    newUser: '/sign-up',
    error: '/sign-in',
  },
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60,
  },
  adapter: MongoDBAdapter(client),
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
    CredentialsProvider({
      credentials: {
        email: { type: 'email' },
        password: { type: 'password' },
      },
      async authorize(credentials, request) {
        await connectToDatabase()
        if (credentials == null) return null

        // Limit brute-force attempts per email+IP — doesn't block a
        // distributed attack, but stops the common case of someone
        // scripting password guesses against one account.
        const ip = request?.headers?.get('x-forwarded-for')?.split(',')[0].trim()
          || request?.headers?.get('x-real-ip')
          || 'unknown'
        const { allowed } = checkRateLimit(
          `signin:${credentials.email}:${ip}`,
          10,
          15 * 60 * 1000
        )
        if (!allowed) return null

        // Emails are stored lowercase; phone keyboards often capitalise or
        // add a trailing space. Fall back to the raw value for older accounts.
        const rawEmail = String(credentials.email ?? '').trim()
        const user =
          (await User.findOne({ email: rawEmail.toLowerCase() })) ||
          (await User.findOne({ email: rawEmail }))
        if (user && user.password) {
          const isMatch = await bcrypt.compare(
            credentials.password as string,
            user.password
          )
          if (isMatch) {
            return {
              id:            user._id.toString(),
              name:          user.name,
              email:         user.email,
              role:          user.role,
              vendorProfile: user.vendorProfile ?? null,
            }
          }
        }
        return null
      },
    }),
  ],
  callbacks: {
    jwt: async ({ token, user, trigger, session }) => {
      if (user) {
        // Fresh login — pull full user from DB to get vendorProfile
        await connectToDatabase()
        const dbUser = await User.findById(user.id).lean() as any

        if (dbUser && !dbUser.name) {
          await User.findByIdAndUpdate(user.id, {
            name: user.name || user.email!.split('@')[0],
          })
        }

        token.name          = dbUser?.name || user.email!.split('@')[0]
        // Normalize role — accept both 'admin' and 'Admin'
token.role = dbUser?.role || 'User'
        token.vendorProfile = dbUser?.vendorProfile ?? null
      }

      // Any explicit session update() re-reads role + vendorProfile from the
      // database. This used to run only when a name was supplied, so a
      // buyer who just became a vendor kept a stale "User" role in their
      // cookie and route guards kept sending them back to /become-vendor.
      // Role and vendorProfile only ever come from the DB, never from the
      // client-supplied payload.
      if (trigger === 'update') {
        if (session?.user?.name) token.name = session.user.name
        await connectToDatabase()
        const dbUser = await User.findById(token.sub).lean() as any
        token.role          = dbUser?.role          ?? token.role
        token.vendorProfile = dbUser?.vendorProfile ?? null
      }

      return token
    },

    session: async ({ session, user, trigger, token }) => {
      session.user.id            = token.sub as string
      session.user.role          = token.role as string
      session.user.name          = token.name as string
      session.user.vendorProfile = (token.vendorProfile as any) ?? null

      if (trigger === 'update') {
        session.user.name = user?.name
      }
      return session
    },
  },
})