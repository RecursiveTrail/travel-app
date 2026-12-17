export type CatalogCategory = 'animal' | 'bird' | 'fruit'

export type CatalogItem = {
  id: string
  category: CatalogCategory
  nameEn: string
  nameHi: string
  imageUrl: string
  imageAttribution: string
  youtubeId: string
  youtubeTitle: string
}
