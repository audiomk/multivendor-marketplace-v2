import Image from 'next/image'
import Link from 'next/link'
import React from 'react'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { IProduct } from '@/lib/db/models/product.model'
import Rating from './rating'
import { formatNumber, generateId, round2 } from '@/lib/utils'
import ProductPrice from './product-price'
import ImageHover from './image-hover'
import AddToCart from './add-to-cart'
import WishlistButton from './wishlist-button'
import ProductLabels from './product-labels'
import { NO_BRAND } from '@/lib/constants'
// Added BadgeCheck to the imports
import { Store, BadgeCheck } from 'lucide-react'

const ProductCard = ({
  product,
  hideBorder = false,
  hideDetails = false,
  hideAddToCart = false,
  initialInWishlist = false,
}: {
  product: IProduct
  hideDetails?: boolean
  hideBorder?: boolean
  hideAddToCart?: boolean
  initialInWishlist?: boolean
}) => {
  const vendorData  = (product as any).vendorId
const vendor      = vendorData?.vendorProfile
const isVerified  = vendorData?.verification?.isVerified || false

  const ProductImage = () => (
    <div className='relative'>
      <WishlistButton productId={product._id} initialInWishlist={initialInWishlist} />
      <Link href={`/product/${product.slug}`}>
      <div className='relative h-52'>
        {product.images.length > 1 ? (
          <ImageHover
            src={product.images[0]}
            hoverSrc={product.images[1]}
            alt={product.name}
          />
        ) : (
          // Cleaned up double relative h-52 nesting here
          <Image
            src={product.images[0]}
            alt={product.name}
            fill
            sizes='80vw'
            className='object-contain'
          />
        )}
      </div>
      </Link>
    </div>
  )

  const ProductDetails = () => (
    <div className='flex-1 space-y-2'>
      {product.brand !== NO_BRAND && <p className='font-bold'>{product.brand}</p>}
      <ProductLabels
        condition={product.condition}
        city={vendor?.city}
        className='justify-center'
      />

      {/* Vendor store link */}
      {vendor?.storeSlug && (
    <Link
      href={`/store/${vendor.storeSlug}`}
      className='flex items-center justify-center gap-1
             text-xs text-blue-600 hover:underline'
    >
    <Store size={10} />
    {vendor.storeName}
    {isVerified && (
      <BadgeCheck size={10} className='text-green-600' />
    )}
  </Link>
)}

      <Link
        href={`/product/${product.slug}`}
        className='overflow-hidden text-ellipsis'
        style={{
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
        }}
      >
        {product.name}
      </Link>
      <div className='flex gap-2 justify-center min-h-6'>
        {product.numReviews > 0 && (
          <>
            <Rating rating={product.avgRating} />
            <span>({formatNumber(product.numReviews)})</span>
          </>
        )}
      </div>
      <ProductPrice
        isDeal={product.tags.includes('todays-deal')}
        price={product.price}
        listPrice={product.listPrice}
        forListing
      />
    </div>
  )

  const AddButton = () => (
    <div className='w-full text-center'>
      <AddToCart
        minimal
        item={{
          clientId: generateId(),
          product: product._id,
          size: product.sizes[0],
          color: product.colors[0],
          countInStock: product.countInStock,
          name: product.name,
          slug: product.slug,
          category: product.category,
          price: round2(product.price),
          quantity: 1,
          image: product.images[0],
        }}
      />
    </div>
  )

  return hideBorder ? (
    <div className='flex flex-col'>
      <ProductImage />
      {!hideDetails && (
        <>
          <div className='p-3 flex-1 text-center'>
            <ProductDetails />
          </div>
          {!hideAddToCart && <AddButton />}
        </>
      )}
    </div>
  ) : (
    <Card className='flex flex-col'>
      <CardHeader className='p-3'>
        <ProductImage />
      </CardHeader>
      {!hideDetails && (
        <>
          <CardContent className='p-3 flex-1 text-center'>
            <ProductDetails />
          </CardContent>
          <CardFooter className='p-3'>
            {!hideAddToCart && <AddButton />}
          </CardFooter>
        </>
      )}
    </Card>
  )
}

export default ProductCard