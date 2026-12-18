export type CatalogCategory = 'animal' | 'bird' | 'fruit'

export type CatalogItem = {
  id: string
  category: CatalogCategory
  nameEn: string
  nameHi: string
  /** Preferred multi-image list (full-bleed reel pages). */
  images?: string[]
  /** Legacy single image; used as fallback when `images` is empty. */
  imageUrl: string
  imageAttribution: string
  /** Retired from Watch UX; may remain in JSON unused. */
  youtubeId?: string
  youtubeTitle?: string
}

/** Resolve display images for a catalog item (≥1). */
export function itemImages(item: CatalogItem): string[] {
  if (item.images && item.images.length > 0) return item.images
  if (item.imageUrl) return [item.imageUrl]
  return []
}
