// Reads price lists the way sellers type them on WhatsApp. Used in the browser.

export type Caption = { name: string; price?: number }

const AMOUNT = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)`

// Tried in order. A bare number is never a price ("iPhone 12").
const PRICE_PATTERNS = [
  new RegExp(String.raw`(?:us\s?\$|usd|\$)\s*${AMOUNT}`, 'i'),
  new RegExp(String.raw`${AMOUNT}\s*(?:usd\b|us\$|\$|dollars?\b)`, 'i'),
  // "Kettle - 15" or "Kettle @15", but not a range such as "size 30 - 34".
  new RegExp(String.raw`(?<!\d\s*)[-–—@=:]\s*${AMOUNT}\s*$`),
]

function toNumber(text: string) {
  const thousands = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)
  return Number(thousands ? text.replace(/,/g, '') : text.replace(',', '.'))
}

export function parseCaption(line: string): Caption {
  // Drop WhatsApp bold/italic marks and list numbering.
  let name = line.replace(/[*_~]/g, '').replace(/^\s*\d{1,2}[.)]\s+/, '')
  let price: number | undefined
  for (const pattern of PRICE_PATTERNS) {
    const match = name.match(pattern)
    if (match) {
      price = toNumber(match[1])
      name = name.slice(0, match.index) + name.slice(match.index! + match[0].length)
      break
    }
  }
  name = name
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—@=:,.|]+|[\s\-–—@=:,|]+$/g, '')
  return price ? { name, price } : { name }
}

// One item per non-empty line, in the order the photos were added.
export function parseList(text: string): Caption[] {
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map(parseCaption)
}
