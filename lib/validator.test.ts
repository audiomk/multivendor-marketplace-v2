import { describe, it, expect } from 'vitest'
import { UserSignUpSchema, UserSignInSchema } from './validator'

// Phone keyboards capitalise the first letter and add a trailing space after
// an autocomplete suggestion — these used to be rejected as "Email is invalid".
describe('email normalisation', () => {
  const base = { name: ' Jo Doe ', password: 'secret1', confirmPassword: 'secret1' }

  it('trims and lowercases the email on sign-up', () => {
    const r = UserSignUpSchema.parse({ ...base, email: ' Me@Gmail.com ' })
    expect(r.email).toBe('me@gmail.com')
    expect(r.name).toBe('Jo Doe')
  })

  it('does the same on sign-in', () => {
    expect(UserSignInSchema.parse({ email: 'Me@Gmail.com ', password: 'xyz' }).email).toBe('me@gmail.com')
  })

  it('requires a 6+ character password to sign up', () => {
    expect(UserSignUpSchema.safeParse({ ...base, email: 'a@b.co', password: 'abc', confirmPassword: 'abc' }).success).toBe(false)
  })

  it('still rejects mismatched passwords', () => {
    expect(UserSignUpSchema.safeParse({ ...base, email: 'a@b.co', confirmPassword: 'different' }).success).toBe(false)
  })
})
