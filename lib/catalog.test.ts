import { describe, expect, it } from 'vitest'
import { parseCaption, parseList } from './catalog'
import { safeCallbackUrl } from './utils'

describe('parseCaption', () => {
  it.each([
    ['Blue dress size S $20', 'Blue dress size S', 20],
    ['Sneakers US$35.50', 'Sneakers', 35.5],
    ['*Kettle* - 15', 'Kettle', 15],
    ['2. Handbag @ 30', 'Handbag', 30],
    ['Fridge 1,200 USD', 'Fridge', 1200],
    ['$8,50 lip gloss', 'lip gloss', 8.5],
  ])('reads %s', (line, name, price) => {
    expect(parseCaption(line)).toEqual({ name, price })
  })

  it('does not guess a price from a model number or a size range', () => {
    expect(parseCaption('iPhone 12')).toEqual({ name: 'iPhone 12' })
    expect(parseCaption('Jeans size 30 - 34')).toEqual({ name: 'Jeans size 30 - 34' })
  })

  it('gives one item per non-empty line', () => {
    expect(parseList('Cup $2\n\nPlate $3\n')).toHaveLength(2)
  })
})

describe('safeCallbackUrl', () => {
  it('keeps paths on this site', () => {
    expect(safeCallbackUrl('/become-vendor')).toBe('/become-vendor')
    expect(safeCallbackUrl('/search?tag=new&page=2')).toBe('/search?tag=new&page=2')
  })

  it('refuses anything that leaves the site', () => {
    for (const url of ['https://bad.example', '//bad.example', '/\\bad.example',
      '/\t/bad.example', 'javascript:alert(1)', '', undefined]) {
      expect(safeCallbackUrl(url)).toBe('/')
    }
  })
})
