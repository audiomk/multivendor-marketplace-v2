import { auth } from '@/auth'
import AddToCart from '@/components/shared/product/add-to-cart'
import { Store } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import {
  getProductBySlug,
  getRelatedProductsByCategory,
} from '@/lib/actions/product.actions'
import ReviewList from './review-list'
import { generateId, round2 } from '@/lib/utils'
import SelectVariant from '@/components/shared/product/select-variant'
import ProductPrice from '@/components/shared/product/product-price'
import ProductGallery from '@/components/shared/product/product-gallery'
import AddToBrowsingHistory from '@/components/shared/product/add-to-browsing-history'
import { Separator } from '@/components/ui/separator'
import BrowsingHistoryList from '@/components/shared/browsing-history-list'
import RatingSummary from '@/components/shared/product/rating-summary'
import ProductSlider from '@/components/shared/product/product-slider'
import { getTranslations } from 'next-intl/server'
import { buildProductJsonLd } from '@/lib/structured-data'
import MessageSellerButton from '@/components/shared/messages/message-seller-button'
import { getSetting } from '@/lib/actions/setting.actions'
import { getMyWishlistIds } from '@/lib/actions/wishlist.actions'
import { getWhatsAppSellerIds } from '@/lib/whatsapp-contact'
import WhatsAppButton from '@/components/shared/whatsapp-button'
import PriceAlertButton from '@/components/shared/product/price-alert-button'
import ProductLabels from '@/components/shared/product/product-labels'
import { NO_BRAND } from '@/lib/constants'

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>
}) {
  const t = await getTranslations()
  const params = await props.params
  const product = await getProductBySlug(params.slug)
  if (!product) {
    return { title: t('Product.Product not found') }
  }
  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: product.name,
      description: product.description,
      images: product.images,
      type: 'website',
    },
  }
}

export default async function ProductDetails(props: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page: string; color: string; size: string }>
}) {
  const searchParams = await props.searchParams
  const { page, color, size } = searchParams
  const params = await props.params
  const { slug } = params
  const session = await auth()
  const product = await getProductBySlug(slug)

  const relatedProducts = await getRelatedProductsByCategory({
    category: product.category,
    productId: product._id,
    page: Number(page || '1'),
  })

  const t = await getTranslations()
  const vendor = (product as any).vendorId
  const { site } = await getSetting()
  const sellerId = vendor?._id ? String(vendor._id) : ''
  const isOwnProduct = !!sellerId && session?.user?.id === sellerId
  const [whatsappSellers, savedIds] = await Promise.all([
    getWhatsAppSellerIds(sellerId ? [sellerId] : []),
    getMyWishlistIds(),
  ])

  const productJsonLd = buildProductJsonLd({
    name: product.name,
    description: product.description,
    images: product.images,
    brand: product.brand,
    slug: product.slug,
    price: product.price,
    countInStock: product.countInStock,
    avgRating: product.avgRating,
    numReviews: product.numReviews,
    siteUrl: site.url,
  })

  return (
    <div>
      {/* eslint-disable-next-line react/no-danger */}
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <AddToBrowsingHistory id={product._id} category={product.category} />

      <section>
        <div className='grid grid-cols-1 md:grid-cols-5'>
          {/* Gallery */}
          <div className='col-span-2'>
            <ProductGallery images={product.images} />
          </div>

          {/* Info */}
          <div className='flex w-full flex-col gap-2 md:p-5 col-span-2'>
            <div className='flex flex-col gap-3'>
              <p className='p-medium-16 rounded-full bg-grey-500/10 text-grey-500'>
                {product.brand !== NO_BRAND && `${t('Product.Brand')} ${product.brand} `}
                {product.category}
              </p>

              {/* Sold by vendor */}
{vendor?.vendorProfile?.storeSlug && (
  <a
    href={`/store/${vendor.vendorProfile.storeSlug}`}
    className='text-sm text-blue-600 hover:underline flex items-center gap-1 w-fit'
  >
    <Store className='w-3 h-3' />
    Visit {vendor.vendorProfile.storeName || 'Store'}
  </a>
)}
{vendor?._id && session?.user?.id !== vendor._id.toString() && (
  <MessageSellerButton vendorId={vendor._id.toString()} productId={product._id} />
)}
{whatsappSellers.has(sellerId) && !isOwnProduct && (
  <WhatsAppButton query={{ product: String(product._id) }} />
)}

              <h1 className='font-bold text-lg lg:text-xl'>{product.name}</h1>
              <ProductLabels
                condition={product.condition}
                city={vendor?.vendorProfile?.city}
              />

              <RatingSummary
                avgRating={product.avgRating}
                numReviews={product.numReviews}
                asPopover
                ratingDistribution={product.ratingDistribution}
              />
              <Separator />
              <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
                <div className='flex gap-3'>
                  <ProductPrice
                    price={product.price}
                    listPrice={product.listPrice}
                    isDeal={product.tags.includes('todays-deal')}
                    forListing={false}
                  />
                </div>
              </div>
              {!isOwnProduct && (
                <PriceAlertButton
                  productId={String(product._id)}
                  initialSaved={savedIds.includes(String(product._id))}
                />
              )}
            </div>

            <div>
              <SelectVariant
                product={product}
                size={size || product.sizes[0]}
                color={color || product.colors[0]}
              />
            </div>
            <Separator className='my-2' />
            <div className='flex flex-col gap-2'>
              <p className='p-bold-20 text-grey-600'>
                {t('Product.Description')}:
              </p>
              <p className='p-medium-16 lg:p-regular-18'>
                {product.description}
              </p>
            </div>
          </div>

          {/* Add to cart */}
          <div>
            <Card>
              <CardContent className='p-4 flex flex-col gap-4'>
                <ProductPrice price={product.price} />

                {product.countInStock > 0 && product.countInStock <= 3 && (
                  <div className='text-destructive font-bold'>
                    {`Only ${product.countInStock} left in stock — order soon`}
                  </div>
                )}

                {product.countInStock !== 0 ? (
                  <div className='text-green-700 text-xl'>
                    {t('Product.In Stock')}
                  </div>
                ) : (
                  <div className='text-destructive text-xl'>
                    {t('Product.Out of Stock')}
                  </div>
                )}

                {product.countInStock !== 0 && (
                  <div className='flex justify-center items-center'>
                    <AddToCart
                      item={{
                        clientId:     generateId(),
                        product:      product._id,
                        countInStock: product.countInStock,
                        name:         product.name,
                        slug:         product.slug,
                        category:     product.category,
                        price:        round2(product.price),
                        quantity:     1,
                        image:        product.images[0],
                        size:         size || product.sizes[0],
                        color:        color || product.colors[0],
                      }}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className='mt-10'>
        <h2 className='h2-bold mb-2' id='reviews'>
          {t('Product.Customer Reviews')}
        </h2>
        <ReviewList product={product} userId={session?.user.id} />
      </section>

      <section className='mt-10'>
        <ProductSlider
          products={relatedProducts.data}
          title={t('Product.Best Sellers in', { name: product.category })}
        />
      </section>

      <section>
        <BrowsingHistoryList className='mt-10' />
      </section>
    </div>
  )
}