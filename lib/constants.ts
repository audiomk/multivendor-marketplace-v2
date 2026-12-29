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

// Tax added at checkout, as a fraction. 0 while the business isn't VAT
// registered (only registered businesses may charge VAT). If that changes,
// set the current rate here, e.g. 0.155.
export const TAX_RATE = 0

// The only seller fields that may be sent to visitors. The rest of a seller's
// record (ID and tax documents, phone numbers) must never leave the server.
export const PUBLIC_VENDOR_FIELDS =
  'vendorProfile.storeName vendorProfile.storeSlug vendorProfile.logo vendorProfile.city verification.isVerified'

// Saved for quick-upload items; not shown to shoppers.
export const NO_BRAND = 'Unbranded'

// Offered in the quick upload alongside categories already in use.
export const SUGGESTED_CATEGORIES = [
  'Clothes', 'Shoes', 'Bags', 'Accessories', 'Electronics', 'Home',
  'Hair and Beauty', 'Kids and Baby', 'Food', 'Other',
]

// Where a seller can say they are based. Shown on their listings.
export const ZIM_CITIES = [
  'Harare', 'Bulawayo', 'Mutare', 'Gweru', 'Chitungwiza', 'Kwekwe', 'Masvingo',
  'Kadoma', 'Chinhoyi', 'Marondera', 'Bindura', 'Victoria Falls', 'Beitbridge',
  'Hwange', 'Kariba', 'Zvishavane',
]

export const CONDITION_LABELS: Record<string, string> = { new: 'New', used: 'Used' }

// The other side of a chat, order or report only needs to know the store.
export const SELLER_NAME_FIELDS = 'name vendorProfile.storeName'

