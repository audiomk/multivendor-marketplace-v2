'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { createVendorProductsBulk } from '@/lib/actions/vendor.actions'
import { parseList } from '@/lib/catalog'
import { compressImage } from '@/lib/compress-image'
import { uploadFiles } from '@/lib/uploadthing'

type Item = {
  key: string
  image: string // empty while uploading
  name: string
  price: string
  stock: string
  sizes: string
  error?: string
}

const selectClass = 'w-full rounded-md border bg-background px-3 py-2 text-sm'

export default function BulkUpload({
  categories,
  storeSlug,
}: {
  categories: string[]
  storeSlug: string
}) {
  const [items, setItems] = useState<Item[]>([])
  const [category, setCategory] = useState('')
  const [condition, setCondition] = useState<'' | 'new' | 'used'>('')
  const [list, setList] = useState('')
  const [uploading, setUploading] = useState(0)
  const [publishing, setPublishing] = useState(false)
  const [published, setPublished] = useState(0)
  const [restored, setRestored] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const { toast } = useToast()
  const draftKey = `quick-upload:${storeSlug}`

  // Keep the list if the page is closed or the connection drops.
  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || 'null')
      if (draft) {
        setItems(draft.items ?? [])
        setCategory(draft.category ?? '')
        setCondition(draft.condition ?? '')
      }
    } catch {}
    setRestored(true)
  }, [draftKey])

  useEffect(() => {
    if (!restored) return
    const ready = items.filter((item) => item.image)
    try {
      localStorage.setItem(draftKey, JSON.stringify({ items: ready, category, condition }))
    } catch {}
  }, [items, category, condition, restored, draftKey])

  const update = (key: string, changes: Partial<Item>) =>
    setItems((all) => all.map((item) => (item.key === key ? { ...item, ...changes } : item)))

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return
    const chosen = Array.from(files).slice(0, 50 - items.length)
    const added = chosen.map((file) => ({
      file,
      item: { key: crypto.randomUUID(), image: '', name: '', price: '', stock: '1', sizes: '' },
    }))
    setItems((all) => [...all, ...added.map((a) => a.item)])
    setUploading((n) => n + added.length)
    // One at a time, which copes better with a slow connection.
    for (const { file, item } of added) {
      try {
        const [result] = await uploadFiles('imageUploader', {
          files: [await compressImage(file)],
        })
        update(item.key, { image: result.url })
      } catch {
        setItems((all) => all.filter((i) => i.key !== item.key))
        toast({ variant: 'destructive', description: `${file.name} did not upload. Add it again.` })
      } finally {
        setUploading((n) => n - 1)
      }
    }
  }

  const fillFromList = () => {
    const captions = parseList(list)
    setItems((all) =>
      all.map((item, i) => {
        const caption = captions[i]
        if (!caption) return item
        return {
          ...item,
          name: caption.name || item.name,
          price: caption.price ? String(caption.price) : item.price,
          error: undefined,
        }
      })
    )
    if (captions.length !== items.length) {
      toast({
        description: `Your list has ${captions.length} lines for ${items.length} photos. Check they line up.`,
      })
    }
  }

  const isComplete = (item: Item) =>
    !!item.image && item.name.trim().length >= 3 && Number(item.price) > 0
  const complete = items.filter(isComplete)

  const publish = async () => {
    if (!category) {
      toast({ variant: 'destructive', description: 'Choose a category first.' })
      return
    }
    setPublishing(true)
    const res = await createVendorProductsBulk(
      complete.map((item) => ({
        key: item.key,
        image: item.image,
        name: item.name,
        price: Number(item.price),
        countInStock: Number(item.stock || 0),
        sizes: item.sizes.split(',').map((s) => s.trim()).filter(Boolean),
        category,
        condition,
      }))
    ).catch(() => null)
    setPublishing(false)
    if (!res?.success) {
      toast({ variant: 'destructive', description: res?.message || 'Could not publish. Try again.' })
      return
    }
    const errors = new Map(res.failed.map((f) => [f.key, f.message]))
    setItems((all) =>
      all
        .filter((item) => !res.saved.includes(item.key))
        .map((item) => ({ ...item, error: errors.get(item.key) }))
    )
    setList('')
    setPublished((n) => n + res.saved.length)
    toast({ description: res.message })
  }

  const shareStore = () => {
    const url = `${window.location.origin}/store/${storeSlug}`
    window.open(`https://wa.me/?text=${encodeURIComponent(`See my shop on Indaba Cart: ${url}`)}`, '_blank')
  }

  return (
    <div className='mx-auto max-w-xl space-y-4'>
      <div>
        <h1 className='text-2xl font-bold'>Add many products</h1>
        <p className='text-sm text-muted-foreground'>
          Pick your photos, give each a name and price, then publish.
        </p>
      </div>

      {published > 0 && (
        <div className='space-y-2 rounded-lg border border-green-600 p-3 text-sm'>
          <p className='font-semibold'>
            {published} {published === 1 ? 'product is' : 'products are'} live in your store.
          </p>
          <div className='flex flex-wrap gap-2'>
            <Button size='sm' onClick={shareStore}>Share my store on WhatsApp</Button>
            <Button size='sm' variant='outline' asChild>
              <Link href={`/store/${storeSlug}`}>View my store</Link>
            </Button>
          </div>
        </div>
      )}

      <input
        ref={fileInput}
        type='file'
        accept='image/*'
        multiple
        className='hidden'
        onChange={(e) => {
          addPhotos(e.target.files)
          e.target.value = ''
        }}
      />
      <Button
        size='lg'
        className='w-full gap-2'
        disabled={items.length >= 50}
        onClick={() => fileInput.current?.click()}
      >
        <Camera className='w-5 h-5' />
        {items.length ? 'Add more photos' : 'Add photos'}
      </Button>

      {items.length > 0 && (
        <>
          <div className='grid grid-cols-2 gap-3'>
            <div className='space-y-1'>
              <Label htmlFor='category'>Category for these</Label>
              <select id='category' className={selectClass} value={category}
                onChange={(e) => setCategory(e.target.value)}>
                <option value=''>Choose...</option>
                {categories.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>
            <div className='space-y-1'>
              <Label htmlFor='condition'>Condition</Label>
              <select id='condition' className={selectClass} value={condition}
                onChange={(e) => setCondition(e.target.value as '' | 'new' | 'used')}>
                <option value=''>Not stated</option>
                <option value='new'>New</option>
                <option value='used'>Used</option>
              </select>
            </div>
          </div>

          <details className='rounded-lg border p-3 text-sm'>
            <summary className='cursor-pointer font-medium'>Paste your WhatsApp price list</summary>
            <p className='my-2 text-muted-foreground'>
              One item per line, in the same order as the photos. For example: Blue dress $20
            </p>
            <textarea
              value={list}
              onChange={(e) => setList(e.target.value)}
              rows={5}
              className={selectClass}
              placeholder={'Blue dress $20\nSneakers $35'}
            />
            <Button size='sm' variant='outline' className='mt-2' onClick={fillFromList}
              disabled={!list.trim()}>
              Fill in names and prices
            </Button>
          </details>

          <ul className='space-y-3'>
            {items.map((item, index) => (
              <li key={item.key} className='flex gap-3 rounded-lg border p-3'>
                <div className='relative h-24 w-24 shrink-0 overflow-hidden rounded bg-muted'>
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image} alt={`Photo ${index + 1}`} className='h-full w-full object-cover' />
                  ) : (
                    <Loader2 className='absolute inset-0 m-auto w-6 h-6 animate-spin' />
                  )}
                </div>
                <div className='min-w-0 flex-1 space-y-2'>
                  <Input aria-label={`Name of item ${index + 1}`} placeholder='Name' value={item.name}
                    onChange={(e) => update(item.key, { name: e.target.value, error: undefined })} />
                  <div className='flex gap-2'>
                    <Input aria-label={`Price of item ${index + 1}`} placeholder='Price $' inputMode='decimal'
                      value={item.price}
                      onChange={(e) => update(item.key, { price: e.target.value.replace(',', '.'), error: undefined })} />
                    <Input aria-label={`How many of item ${index + 1}`} placeholder='Qty' inputMode='numeric'
                      className='w-20' value={item.stock}
                      onChange={(e) => update(item.key, { stock: e.target.value.replace(/\D/g, '') })} />
                  </div>
                  <div className='flex gap-2'>
                    <Input aria-label={`Sizes of item ${index + 1}`} placeholder='Sizes, if any: S, M'
                      value={item.sizes}
                      onChange={(e) => update(item.key, { sizes: e.target.value })} />
                    <Button variant='ghost' size='icon' aria-label={`Remove item ${index + 1}`}
                      onClick={() => setItems((all) => all.filter((i) => i.key !== item.key))}>
                      <Trash2 className='w-4 h-4' />
                    </Button>
                  </div>
                  {item.error && <p className='text-sm text-destructive'>{item.error}</p>}
                </div>
              </li>
            ))}
          </ul>

          <div className='sticky bottom-0 bg-background py-3 pr-16 md:pr-0'>
            <Button size='lg' className='w-full' onClick={publish}
              disabled={publishing || uploading > 0 || complete.length === 0}>
              {uploading > 0
                ? `Uploading ${uploading} photos...`
                : publishing
                  ? 'Publishing...'
                  : `Publish ${complete.length} of ${items.length}`}
            </Button>
            {complete.length < items.length && uploading === 0 && (
              <p className='mt-1 text-center text-xs text-muted-foreground'>
                Items need a name and a price before they can be published.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
