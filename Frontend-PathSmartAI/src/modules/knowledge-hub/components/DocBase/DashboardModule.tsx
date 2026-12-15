import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, BookOpen, FileText, FolderOpen, Package, Pin, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/services/apiClient';

type Product = { id:string; name:string; articles:number; published:number };
type Entry = { id:string; title:string; product:string; project:string; workspace:string;
  lang:string; updated?:string; status?:string; published?:boolean };
type Overview = { products:Product[]; assets:number; recent:Entry[]; pins:Entry[]; categories:Entry[] };

function readerLink(item:Entry, category=false) {
  const params = new URLSearchParams({tab:'dashboard', viewer:'1', [category?'cat':'viewerArt']:item.id});
  if (item.project) params.set('proj',item.project);
  if (item.workspace) params.set('ws',item.workspace);
  if (item.lang) params.set('lang',item.lang);
  return '?' + params;
}

export function DashboardModule({setTab}:{setTab:(id:string)=>void}) {
  const {user} = useAuth();
  const [filter,setFilter] = useState('');
  const [pinned,setPinned] = useState(false);
  const {data,isFetching,isError,refetch,dataUpdatedAt} = useQuery({
    queryKey:['knowledge-dashboard',user?.id],
    enabled:!!user?.id,
    gcTime:0,
    refetchInterval:60000,
    retry:false,
    queryFn:({signal})=>apiClient.get<unknown,Overview>('/knowledge/dashboard',{signal}),
  });
  if (!data) return <div className="db-card p-8 text-center" role="status">
    {isError ? <>Couldn’t load your dashboard. <button className="underline" onClick={()=>refetch()}>Try again</button></> :
      'Loading your workspace…'}
  </div>;
  const articles = data.products.reduce((sum,p)=>sum+p.articles,0);
  const published = data.products.reduce((sum,p)=>sum+p.published,0);
  const rate = (n:number,total:number)=>total ? Math.round(n*100/total)+'%' : '—';
  const products = data.products.filter(p=>p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const entries = pinned ? [...data.pins,...data.categories] : data.recent;
  const cards = [
    {label:'Products',value:data.products.length,icon:Package,color:'var(--db-accent)',tab:'projects'},
    {label:'Articles',value:articles,icon:FileText,color:'var(--db-blue)',tab:'manage-docs'},
    {label:'Library assets',value:data.assets,icon:FolderOpen,color:'var(--db-purple)',tab:'assets'},
    {label:'Published',value:rate(published,articles),icon:BookOpen,color:'var(--db-green)',tab:'manage-docs'},
  ];
  return <section className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-7">
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div><h2 className="text-xl font-bold">Your workspace</h2>
        <p className="text-sm text-[var(--db-text2)]">{published} of {articles} articles published across your products</p></div>
      <button onClick={()=>refetch()} disabled={isFetching} className="flex items-center gap-2 text-sm text-[var(--db-text2)] hover:text-[var(--db-accent)]">
        <RefreshCw size={15} className={isFetching?'animate-spin':''}/>
        {isError?'Refresh failed · Retry':isFetching?'Refreshing…':'Updated '+new Date(dataUpdatedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}
      </button>
    </div>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      {cards.map(({label,value,icon:Icon,color,tab})=><button key={label} onClick={()=>setTab(tab)}
        className="db-card text-left p-4 sm:p-5 transition hover:brightness-125">
        <div className="flex justify-between items-center gap-2 text-sm text-[var(--db-text2)]">{label}
          <Icon size={19} style={{color}}/></div>
        <div className="mt-2 text-3xl font-bold tabular-nums">{value}</div>
      </button>)}
    </div>
    <div className="grid gap-4 xl:grid-cols-5 items-start">
      <div className="db-card xl:col-span-3 min-w-0 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="font-semibold text-lg">Publishing by product</h3>
          <label className="flex items-center gap-2 bg-[var(--db-surface2)] rounded-lg px-3 py-2">
            <Search size={15}/><input aria-label="Filter products" placeholder="Find a product" value={filter}
              onChange={e=>setFilter(e.target.value)} className="w-32 text-sm bg-transparent"/></label>
        </div>
        {products.map(p=><a key={p.id} href={import.meta.env.BASE_URL+'guide/products/'+p.id}
          className="group flex items-center gap-4 py-4 border-t border-[var(--db-border)]">
          <span className="rounded-lg p-3 bg-[var(--db-surface2)] text-[var(--db-accent)]"><Package size={18}/></span>
          <div className="flex-1 min-w-0"><div className="truncate font-medium group-hover:text-[var(--db-accent)]">{p.name}</div>
            <div className="text-xs text-[var(--db-text2)]">{p.articles ? p.published+' of '+p.articles+' published':'No articles yet'}</div></div>
          <div className="w-1/4 text-right tabular-nums text-xs">{rate(p.published,p.articles)}
            <div className="mt-2 h-1.5 rounded-full bg-[var(--db-surface2)]"><div className="h-full rounded-full bg-[var(--db-accent)]"
              style={{width:p.articles?rate(p.published,p.articles):0}}/></div></div>
          <ArrowUpRight size={16}/>
        </a>)}
        {!products.length && <p className="py-6 text-sm text-[var(--db-text2)]">{data.products.length?'No matching products.':'Your products will appear here.'}</p>}
        <a className="inline-block text-sm text-[var(--db-accent)] mt-3" href={import.meta.env.BASE_URL+'guide/products'}>Manage products →</a>
      </div>
      <div className="db-card xl:col-span-2 min-w-0 p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="font-semibold text-lg">{pinned?'Pinned items':'Recent articles'}</h3>
          <button className="flex gap-2 items-center rounded-lg bg-[var(--db-surface2)] px-3 py-2 text-xs" aria-pressed={pinned}
            onClick={()=>setPinned(!pinned)}><Pin size={14}/>{pinned?'Recent':'Pinned'}</button>
        </div>
        {entries.map(item=><a key={item.id} href={readerLink(item,pinned && data.categories.includes(item))}
          className="block border-t border-[var(--db-border)] py-4 hover:text-[var(--db-accent)]">
          <div className="flex items-center gap-2 justify-between"><span className="truncate font-medium">{item.title}</span>
            <span className="rounded-full bg-[var(--db-surface2)] px-2 py-1 text-xs capitalize"
              style={{color:item.published?'var(--db-green)':'var(--db-text2)'}}>{item.status || 'Category'}</span></div>
          <div className="text-xs mt-1 truncate text-[var(--db-text2)]">{item.product}{item.updated && ' · '+new Date(item.updated).toLocaleDateString()}</div>
        </a>)}
        {!entries.length && <p className="text-sm py-6 text-[var(--db-text2)]">{pinned?'No pinned articles or categories yet.':'Your recent articles will appear here.'}</p>}
        <button className="text-sm text-[var(--db-accent)] mt-3" onClick={()=>setTab('manage-docs')}>Manage docs →</button>
      </div>
    </div>
  </section>;
}
