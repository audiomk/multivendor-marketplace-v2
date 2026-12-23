// Product text search: every word typed must appear in the name, category or
// brand. Plurals are trimmed so "shoes" finds "Sneakers" filed under mens-shoes.

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const singular = (word: string) => {
  if (word.length <= 3) return word
  if (/(ss|sh|ch|x)es$/i.test(word)) return word.slice(0, -2)
  if (/[^s]s$/i.test(word)) return word.slice(0, -1)
  return word
}

export function productTextFilter(query: string) {
  const words = query.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return {}
  return {
    $and: words.map((word) => {
      const match = { $regex: escapeRegex(singular(word)), $options: 'i' }
      return { $or: [{ name: match }, { category: match }, { brand: match }] }
    }),
  }
}
