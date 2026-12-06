'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search as SearchIcon, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { timeAgo } from '@/components/post-card';
import type { Post } from '@/lib/types';

export default function SearchPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initial = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initial);
  const [results, setResults] = useState<Post[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = initial.trim();
    if (q.length < 2) { setResults([]); return; }
    setSearching(true);
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('posts')
        .select('*, author:profiles(*), category:categories(*)')
        .or(`title.ilike.%${q}%,content.ilike.%${q}%`)
        .order('created_at', { ascending: false })
        .limit(25);
      setResults(data ?? []);
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [initial]);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Search</h1>
      <div className="relative mt-4">
        <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search posts…"
          className="pl-9"
        />
      </div>

      <div className="mt-4 space-y-3">
        {searching && <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></div>}

        {!searching && query.trim().length >= 2 && results.length === 0 && (
          <p className="py-10 text-center text-sm text-neutral-500">No posts match “{query}”.</p>
        )}

        {!searching && results.map((p) => (
          <Link key={p.id} href={`/post/${p.id}`}
            className="block rounded-xl border border-neutral-200 bg-white p-4 transition-shadow hover:shadow-sm">
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              {p.category && <Badge variant="secondary" className="bg-neutral-100 font-normal">{p.category.name}</Badge>}
              <span>{timeAgo(p.created_at)}</span>
            </div>
            <h2 className="mt-1 font-semibold text-neutral-900">{p.title}</h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-neutral-600">{p.content}</p>
          </Link>
        ))}

        {query.trim().length < 2 && (
          <p className="py-10 text-center text-sm text-neutral-400">Type at least 2 characters to search.</p>
        )}
      </div>
    </div>
  );
}
