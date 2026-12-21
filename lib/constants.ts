export const SENDER_NAME = process.env.SENDER_NAME || 'support'
export const SENDER_EMAIL = process.env.SENDER_EMAIL || 'onboarding@resend.dev'
// Where customer replies to site emails go (the sender address has no inbox).
export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'support@indabacart.com'

export const USER_ROLES = ['Admin', 'User']
export const COLORS = ['Gold', 'Green', 'Red']
export const THEMES = ['Light', 'Dark', 'System']

// Platform commission (%) for new vendors. 0 = vendors keep the full sale.
// Each vendor's own rate is stored on their account.
export const DEFAULT_COMMISSION = 0
