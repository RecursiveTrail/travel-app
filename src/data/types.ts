export type CatalogCategory = 'animal' | 'bird' | 'fruit'

/** One photo of a subject. `w`/`h` are the served pixel size; `focus` is a CSS object-position. */
export type CatalogImage = {
  src: string
  w?: number
  h?: number
  focus?: string
}

export type CatalogItem = {
  id: string
  category: CatalogCategory
  nameEn: string
  nameHi: string
  /** 3–5 photos of the subject, cycled within its reel page. */
  images?: Array<string | CatalogImage>
  /** Legacy single image; used as fallback when `images` is empty. */
  imageUrl: string
  imageAttribution: string
}

/** Resolve display images for a catalog item (≥1). */
export function itemImages(item: CatalogItem): CatalogImage[] {
  const list = item.images?.length ? item.images : item.imageUrl ? [item.imageUrl] : []
  return list.map((entry) => (typeof entry === 'string' ? { src: entry } : entry))
}

/** Small Wikimedia thumb for the blurred backdrop; other hosts get the original. */
export function backdropSrc(src: string, width = 330): string {
  const thumb = src.match(/^(.*\/commons\/thumb\/.+\/)\d+px-([^/]+)$/)
  if (thumb) return `${thumb[1]}${width}px-${thumb[2]}`
  const original = src.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/?]+)$/)
  if (original) return `${original[1]}/thumb/${original[2]}/${original[3]}/${width}px-${original[3]}`
  return src
}
