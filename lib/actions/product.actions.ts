'use server'

import { notifyPriceDrop } from '../price-drop'
import { PUBLIC_VENDOR_FIELDS } from '../constants'
import { productTextFilter } from '../search'
import { connectToDatabase } from '@/lib/db'
import Product, { IProduct } from '@/lib/db/models/product.model'
import { revalidatePath } from 'next/cache'
import { formatError } from '../utils'
import { ProductInputSchema, ProductUpdateSchema } from '../validator'
import { IProductInput } from '@/types'
import { z } from 'zod'
import { getSetting } from './setting.actions'
import { checkAdmin } from './auth-guards'

// CREATE
export async function createProduct(data: IProductInput) {
  try {
    await checkAdmin()
    const product = ProductInputSchema.parse(data)
    await connectToDatabase()
    await Product.create(product)
    revalidatePath('/admin/products')
    return { success: true, message: 'Product created successfully' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// UPDATE
export async function updateProduct(data: z.infer<typeof ProductUpdateSchema>) {
  try {
    await checkAdmin()
    const product = ProductUpdateSchema.parse(data)
    await connectToDatabase()
    // findByIdAndUpdate returns the product as it was before this change.
    const before = await Product.findByIdAndUpdate(product._id, product)
    if (before && product.isPublished) {
      await notifyPriceDrop({
        productId: product._id,
        name: product.name,
        slug: product.slug,
        oldPrice: before.price,
        newPrice: product.price,
        sellerId: before.vendorId?.toString(),
      })
    }
    revalidatePath('/admin/products')
    return { success: true, message: 'Product updated successfully' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// DELETE
export async function deleteProduct(id: string) {
  try {
    await checkAdmin()
    await connectToDatabase()
    const res = await Product.findByIdAndDelete(id)
    if (!res) throw new Error('Product not found')
    revalidatePath('/admin/products')
    return { success: true, message: 'Product deleted successfully' }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// GET ONE PRODUCT BY ID
export async function getProductById(productId: string) {
  await connectToDatabase()
  const product = await Product.findById(productId)
  return JSON.parse(JSON.stringify(product)) as IProduct
}

// GET ONE PRODUCT BY SLUG — with vendor and verification populated
export async function getProductBySlug(slug: string) {
  await connectToDatabase()
  const product = await Product.findOne({ slug, isPublished: true })
    .populate('vendorId', PUBLIC_VENDOR_FIELDS)
  if (!product) throw new Error('Product not found')
  return JSON.parse(JSON.stringify(product)) as IProduct
}

// GET ALL PRODUCTS FOR ADMIN
export async function getAllProductsForAdmin({
  query,
  page = 1,
  sort = 'latest',
  limit,
}: {
  query: string
  page?: number
  sort?: string
  limit?: number
}) {
  await checkAdmin()
  await connectToDatabase()
  const { common: { pageSize } } = await getSetting()
  limit = limit || pageSize

  const queryFilter = query && query !== 'all'
    ? { name: { $regex: query, $options: 'i' } }
    : {}

  const order: Record<string, 1 | -1> =
    sort === 'best-selling'        ? { numSales: -1 }    :
    sort === 'price-low-to-high'   ? { price: 1 }        :
    sort === 'price-high-to-low'   ? { price: -1 }       :
    sort === 'avg-customer-review' ? { avgRating: -1 }   :
    { _id: -1 }

  const products = await Product.find({ ...queryFilter })
    .populate('vendorId', PUBLIC_VENDOR_FIELDS)
    .sort(order)
    .skip(limit * (Number(page) - 1))
    .limit(limit)
    .lean()

  const countProducts = await Product.countDocuments({ ...queryFilter })

  return {
    products:      JSON.parse(JSON.stringify(products)) as IProduct[],
    totalPages:    Math.ceil(countProducts / pageSize),
    totalProducts: countProducts,
    from:          pageSize * (Number(page) - 1) + 1,
    to:            pageSize * (Number(page) - 1) + products.length,
  }
}

export async function getAllCategories() {
  await connectToDatabase()
  return Product.find({ isPublished: true }).distinct('category')
}

export async function getProductsForCard({
  tag,
  limit = 4,
}: {
  tag: string
  limit?: number
}) {
  await connectToDatabase()
  const products = await Product.find(
    { tags: { $in: [tag] }, isPublished: true },
    {
      name:  1,
      href:  { $concat: ['/product/', '$slug'] },
      image: { $arrayElemAt: ['$images', 0] },
    }
  )
    .sort({ createdAt: 'desc' })
    .limit(limit)
  return JSON.parse(JSON.stringify(products)) as {
    name:  string
    href:  string
    image: string
  }[]
}

// GET PRODUCTS BY TAG
export async function getProductsByTag({
  tag,
  limit = 10,
}: {
  tag: string
  limit?: number
}) {
  await connectToDatabase()
  const products = await Product.find({
    tags:        { $in: [tag] },
    isPublished: true,
  })
    .populate('vendorId', PUBLIC_VENDOR_FIELDS)
    .sort({ createdAt: 'desc' })
    .limit(limit)
  return JSON.parse(JSON.stringify(products)) as IProduct[]
}

// GET RELATED PRODUCTS
export async function getRelatedProductsByCategory({
  category,
  productId,
  limit = 4,
  page  = 1,
}: {
  category:  string
  productId: string
  limit?:    number
  page:      number
}) {
  const { common: { pageSize } } = await getSetting()
  limit = limit || pageSize
  await connectToDatabase()

  const skipAmount = (Number(page) - 1) * limit
  const conditions = {
    isPublished: true,
    category,
    _id: { $ne: productId },
  }

  const products = await Product.find(conditions)
    .populate('vendorId', PUBLIC_VENDOR_FIELDS)
    .sort({ numSales: 'desc' })
    .skip(skipAmount)
    .limit(limit)

  const productsCount = await Product.countDocuments(conditions)

  return {
    data:       JSON.parse(JSON.stringify(products)) as IProduct[],
    totalPages: Math.ceil(productsCount / limit),
  }
}

// GET ALL PRODUCTS
export async function getAllProducts({
  query,
  limit,
  page,
  category,
  tag,
  price,
  rating,
  sort,
}: {
  query:     string
  category:  string
  tag:       string
  limit?:    number
  page:      number
  price?:    string
  rating?:   string
  sort?:     string
}) {
  const { common: { pageSize } } = await getSetting()
  limit = limit || pageSize
  await connectToDatabase()

  const queryFilter    = query && query !== 'all' ? productTextFilter(query) : {}
  const categoryFilter = category && category !== 'all' ? { category } : {}
  const tagFilter      = tag && tag !== 'all' ? { tags: tag } : {}
  const ratingFilter   = rating && rating !== 'all'
    ? { avgRating: { $gte: Number(rating) } }
    : {}
  const priceFilter    = price && price !== 'all'
    ? {
        price: {
          $gte: Number(price.split('-')[0]),
          $lte: Number(price.split('-')[1]),
        },
      }
    : {}

  const order: Record<string, 1 | -1> =
    sort === 'best-selling'        ? { numSales: -1 }  :
    sort === 'price-low-to-high'   ? { price: 1 }      :
    sort === 'price-high-to-low'   ? { price: -1 }     :
    sort === 'avg-customer-review' ? { avgRating: -1 } :
    { _id: -1 }

  const products = await Product.find({
    isPublished: true,
    ...queryFilter,
    ...tagFilter,
    ...categoryFilter,
    ...priceFilter,
    ...ratingFilter,
  })
    .populate('vendorId', PUBLIC_VENDOR_FIELDS)
    .sort(order)
    .skip(limit * (Number(page) - 1))
    .limit(limit)
    .lean()

  const countProducts = await Product.countDocuments({
    ...queryFilter,
    ...tagFilter,
    ...categoryFilter,
    ...priceFilter,
    ...ratingFilter,
  })

  return {
    products:      JSON.parse(JSON.stringify(products)) as IProduct[],
    totalPages:    Math.ceil(countProducts / limit),
    totalProducts: countProducts,
    from:          limit * (Number(page) - 1) + 1,
    to:            limit * (Number(page) - 1) + products.length,
  }
}

export async function getAllTags() {
  const tags = await Product.aggregate([
    { $unwind: '$tags' },
    { $group: { _id: null, uniqueTags: { $addToSet: '$tags' } } },
    { $project: { _id: 0, uniqueTags: 1 } },
  ])
  return (
    (tags[0]?.uniqueTags
      .sort((a: string, b: string) => a.localeCompare(b))
      .map((x: string) =>
        x
          .split('-')
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ')
      ) as string[]) || []
  )
}