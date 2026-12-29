import { Metadata } from 'next'
import { auth } from '@/auth'
import { getAllCategories } from '@/lib/actions/product.actions'
import { SUGGESTED_CATEGORIES } from '@/lib/constants'
import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import BulkUpload from './bulk-upload'

export const metadata: Metadata = { title: 'Add many products' }

export default async function BulkUploadPage() {
  const session = await auth()
  await connectToDatabase()
  const [user, used] = await Promise.all([
    User.findById(session?.user?.id).select('vendorProfile.storeSlug').lean(),
    getAllCategories(),
  ])
  const categories = [...new Set([...SUGGESTED_CATEGORIES, ...used])]

  return (
    <BulkUpload
      categories={categories}
      storeSlug={user?.vendorProfile?.storeSlug || ''}
    />
  )
}
