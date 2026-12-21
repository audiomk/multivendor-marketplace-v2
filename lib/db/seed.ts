/* eslint-disable @typescript-eslint/no-explicit-any */
import { TAX_RATE } from '../constants'
import data from '@/lib/data'
import { connectToDatabase } from '.'
import User from './models/user.model'
import Product from './models/product.model'
import Review from './models/review.model'
import { cwd } from 'process'
import { loadEnvConfig } from '@next/env'
import Order from './models/order.model'
import {
  calculateFutureDate,
  calculatePastDate,
  generateId,
  round2,
} from '../utils'
import WebPage from './models/web-page.model'
import Setting from './models/setting.model'
import { OrderItem, IOrderInput, ShippingAddress } from '@/types'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'

loadEnvConfig(cwd())

// This script WIPES Users, Products, Reviews, Orders, Settings and WebPages
// before reseeding demo data. MONGODB_URI is not guaranteed to be a local/dev
// database, so require an explicit, deliberate confirmation before running —
// this prevents an accidental `npm run seed` from destroying real user data.
const isLocalDb = (process.env.MONGODB_URI || '').startsWith('mongodb://localhost')
if (!isLocalDb && process.env.SEED_CONFIRM !== 'yes') {
  console.error(
    `\nRefusing to seed: MONGODB_URI does not look like a local database.\n` +
      `This will DELETE all existing users, products, orders and reviews.\n\n` +
      `If you really want to wipe and reseed this database, run:\n` +
      `  SEED_CONFIRM=yes npm run seed\n`
  )
  process.exit(1)
}

const main = async () => {
  try {
    const { users, products, reviews, webPages, settings } = data

    // Never seed a real, guessable admin password — generate one at seed
    // time and print it once instead of using the hardcoded placeholder.
    const generatedAdminPassword = crypto.randomBytes(12).toString('base64url')
    const seededUsers = users.map((u) =>
      u.email === 'admin@example.com'
        ? { ...u, password: bcrypt.hashSync(generatedAdminPassword, 10) }
        : u
    )

    await connectToDatabase(process.env.MONGODB_URI)

    await User.deleteMany()
    const createdUser = await User.insertMany(seededUsers)

    await Setting.deleteMany()
    const createdSetting = await Setting.insertMany(settings)

    await WebPage.deleteMany()
    await WebPage.insertMany(webPages)

    await Product.deleteMany()

// Fetch real products with working images from dummyjson
const dummyRes  = await fetch('https://dummyjson.com/products?limit=100')
const dummyData = await dummyRes.json()

const fetchedProducts = dummyData.products.map((item: any) => ({
  name:        item.title,
  slug:        item.title
               .toLowerCase()
               .replace(/[^a-z0-9\s-]/g, '')
               .replace(/\s+/g, '-')
               .slice(0, 60) + '-' + item.id,
  category:    item.category,
  images:      item.images?.slice(0, 2) || [item.thumbnail],
  brand:       item.brand || 'Generic',
  description: item.description,
  price:       item.price,
  listPrice:   Math.round(item.price * 1.2 * 100) / 100,
  countInStock: item.stock || 10,
  tags: [
    'new-arrival',
    ...(item.rating >= 4.5              ? ['todays-deal'] : []),
    ...(item.stock < 20                 ? ['featured']    : []),
    ...(item.rating >= 4.0 && item.stock > 50 ? ['best-seller'] : []),
  ],
  colors:      ['Black', 'White', 'Red'],
  sizes:       ['S', 'M', 'L', 'XL'],
  avgRating:   item.rating || 4,
  numReviews:  Math.floor(Math.random() * 100) + 5,
  numSales:    Math.floor(Math.random() * 200),
  isPublished: true,
  ratingDistribution: [
    { rating: 1, count: 1 },
    { rating: 2, count: 2 },
    { rating: 3, count: 3 },
    { rating: 4, count: Math.floor(Math.random() * 10) + 5 },
    { rating: 5, count: Math.floor(Math.random() * 20) + 10 },
  ],
  reviews: [],
}))

const createdProducts = await Product.insertMany(fetchedProducts)

    await Review.deleteMany()
    const rws = []
    for (let i = 0; i < createdProducts.length; i++) {
      let x = 0
      const { ratingDistribution } = createdProducts[i]
      for (let j = 0; j < ratingDistribution.length; j++) {
        for (let k = 0; k < ratingDistribution[j].count; k++) {
          x++
          rws.push({
            ...reviews.filter((x) => x.rating === j + 1)[
              x % reviews.filter((x) => x.rating === j + 1).length
            ],
            isVerifiedPurchase: true,
            product: createdProducts[i]._id,
            user: createdUser[x % createdUser.length]._id,
            updatedAt: Date.now(),
            createdAt: Date.now(),
          })
        }
      }
    }
    const createdReviews = await Review.insertMany(rws)

    await Order.deleteMany()
    const orders = []
    for (let i = 0; i < 200; i++) {
      orders.push(
        await generateOrder(
          i,
          createdUser.map((x) => x._id),
          createdProducts.map((x) => x._id)
        )
      )
    }
    const createdOrders = await Order.insertMany(orders)
    console.log({
      createdUser,
      createdProducts,
      createdReviews,
      createdOrders,
      createdSetting,
      message: 'Seeded database successfully',
    })
    console.log(
      `\nAdmin login:\n  email:    admin@example.com\n  password: ${generatedAdminPassword}\n` +
        `(shown once — save it now; it is not stored anywhere in plaintext)\n`
    )
    process.exit(0)
  } catch (error) {
    console.error(error)
    throw new Error('Failed to seed database')
  }
}

const generateOrder = async (
  i: number,
  users: any,
  products: any
): Promise<IOrderInput> => {
  const product1 = await Product.findById(products[i % products.length])

  const product2 = await Product.findById(
    products[
      i % products.length >= products.length - 1
        ? (i % products.length) - 1
        : (i % products.length) + 1
    ]
  )
  const product3 = await Product.findById(
    products[
      i % products.length >= products.length - 2
        ? (i % products.length) - 2
        : (i % products.length) + 2
    ]
  )

  if (!product1 || !product2 || !product3) throw new Error('Product not found')

  const items = [
    {
      clientId: generateId(),
      product: product1._id,
      name: product1.name,
      slug: product1.slug,
      quantity: 1,
      image: product1.images[0],
      category: product1.category,
      price: product1.price,
      countInStock: product1.countInStock,
    },
    {
      clientId: generateId(),
      product: product2._id,
      name: product2.name,
      slug: product2.slug,
      quantity: 2,
      image: product2.images[0],
      category: product1.category,
      price: product2.price,
      countInStock: product1.countInStock,
    },
    {
      clientId: generateId(),
      product: product3._id,
      name: product3.name,
      slug: product3.slug,
      quantity: 3,
      image: product3.images[0],
      category: product1.category,
      price: product3.price,
      countInStock: product1.countInStock,
    },
  ]

  const order = {
    user: users[i % users.length],
    items: items.map((item) => ({
      ...item,
      product: item.product,
    })),
    shippingAddress: data.users[i % users.length].address,
    paymentMethod: data.users[i % users.length].paymentMethod,
    isPaid: true,
    isDelivered: true,
    paidAt: calculatePastDate(i),
    deliveredAt: calculatePastDate(i),
    createdAt: calculatePastDate(i),
    expectedDeliveryDate: calculateFutureDate(i % 2),
    vendorOrders: [],
    ...calcDeliveryDateAndPriceForSeed({
      items: items,
      shippingAddress: data.users[i % users.length].address,
      deliveryDateIndex: i % 2,
    }),
  }
  return order
}

export const calcDeliveryDateAndPriceForSeed = ({
  items,
  deliveryDateIndex,
}: {
  deliveryDateIndex?: number
  items: OrderItem[]
  shippingAddress?: ShippingAddress
}) => {
  const { availableDeliveryDates } = data.settings[0]
  const itemsPrice = round2(
    items.reduce((acc, item) => acc + item.price * item.quantity, 0)
  )

  const deliveryDate =
    availableDeliveryDates[
      deliveryDateIndex === undefined
        ? availableDeliveryDates.length - 1
        : deliveryDateIndex
    ]

  const shippingPrice = deliveryDate.shippingPrice

  const taxPrice = round2(itemsPrice * TAX_RATE)
  const totalPrice = round2(
    itemsPrice +
      (shippingPrice ? round2(shippingPrice) : 0) +
      (taxPrice ? round2(taxPrice) : 0)
  )
  return {
    availableDeliveryDates,
    deliveryDateIndex:
      deliveryDateIndex === undefined
        ? availableDeliveryDates.length - 1
        : deliveryDateIndex,
    itemsPrice,
    shippingPrice,
    taxPrice,
    totalPrice,
  }
}

main()
