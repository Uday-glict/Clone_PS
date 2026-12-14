export interface DocBaseData {
  stats: { products: number; articles: number; assets: number; compliance: number };
  products: { id: number; name: string; color: string; articles: number; compliance: number }[];
  recentArticles: { id: number; title: string; path: string; status: string; color: string }[];
  assets: { id: number; name: string; type: string; size: string; tags: string[] }[];
  components: { id: number; title: string; type: string; used: number }[];
}
