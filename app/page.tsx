'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Loader2, Inbox } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { PostCard, timeAgo } from '@/components/post-card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import type { Post, Category, Tag, Vote } from '@/lib/types';

export default function HomePage() {
  const { profile } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [myVotes, setMyVotes] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string | null>(searchParams.get('category'));
  const [tag, setTag] = useState<string | null>(searchParams.get('tag'));
  const [sort, setSort] = useState<'hot' | 'new'>('hot');

  useEffect(() => {
    supabase.from('categories').select('*').order('name').then(({ data }) => setCategories(data ?? []));
  }, []);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('posts')
      .select('*, author:profiles(*), category:categories(*), tags:post_tags(tag:tags(*))')
      .limit(30);

    if (category) query = query.eq('category_id', category);
    if (tag) {
      const { data: tagRow } = await supabase.from('tags').select('id').eq('slug', tag).maybeSingle();
      if (tagRow) {
        const { data: pts } = await supabase.from('post_tags').select('post_id').eq('tag_id', tagRow.id);
        const ids = (pts ?? []).map((p) => p.post_id);
        query = ids.length > 0 ? query.in('id', ids) : query.eq('id', '00000000-0000-0000-0000-000000000000');
      } else {
        query = query.eq('id', '00000000-0000-0000-0000-000000000000');
      }
    }

    query = sort === 'hot' ? query.order('score', { ascending: false }).order('created_at', { ascending: false })
                           : query.order('created_at', { ascending: false });

    const { data, error } = await query;
    if (!error) {
      const normalized = (data ?? []).map((p: any) => ({ ...p, tags: (p.tags ?? []).map((t: any) => t.tag).filter(Boolean) }));
      setPosts(normalized);
    }
    setLoading(false);
  }, [category, tag, sort]);

  useEffect(() => { loadPosts(); }, [loadPosts]);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from('votes')
      .select('post_id, value')
      .eq('user_id', profile.id)
      .not('post_id', 'is', null)
      .then(({ data }) => {
        const map: Record<string, number> = {};
        (data ?? []).forEach((v: { post_id: string | null; value: number }) => { if (v.post_id) map[v.post_id] = v.value; });
        setMyVotes(map);
      });
  }, [profile]);

  async function vote(postId: string, value: 1 | -1) {
    if (!profile) {
      router.push('/login');
      return;
    }
    const existing = myVotes[postId];
    if (existing === value) {
      await supabase.from('votes').delete().eq('user_id', profile.id).eq('post_id', postId);
      setMyVotes((m) => { const n = { ...m }; delete n[postId]; return n; });
      setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, score: p.score - value } : p)));
    } else {
      if (existing) {
        await supabase.from('votes').update({ value }).eq('user_id', profile.id).eq('post_id', postId);
        setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, score: p.score + (value - existing) } : p)));
      } else {
        await supabase.from('votes').insert({ post_id: postId, value });
        setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, score: p.score + value } : p)));
      }
      setMyVotes((m) => ({ ...m, [postId]: value }));
    }
  }

  async function flagPost(post: Post) {
    if (!profile) {
      router.push('/login');
      return;
    }
    const reason = window.prompt('Why are you reporting this post? (min 3 characters)');
    if (!reason || reason.trim().length < 3) return;
    const { error } = await supabase.from('flags').insert({ post_id: post.id, reason: reason.trim() });
    if (error) {
      toast({ title: 'Could not submit report', variant: 'destructive' });
    } else {
      toast({ title: 'Report submitted', description: 'A moderator will review it shortly.' });
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Community</h1>
        <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700">
          <Link href="/submit">
            <Plus className="mr-1.5 h-4 w-4" />
            New Post
          </Link>
        </Button>
      </div>

      <div className="sticky top-14 z-30 -mx-4 mt-4 flex items-center gap-2 overflow-x-auto bg-neutral-50 px-4 py-2">
        <button
          onClick={() => { setCategory(null); setTag(null); }}
          className={`whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors ${
            !category && !tag ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => { setCategory(c.id); setTag(null); }}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors ${
              category === c.id ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            {c.name}
          </button>
        ))}
        <div className="ml-auto flex gap-1">
          <button
            onClick={() => setSort('hot')}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
              sort === 'hot' ? 'bg-emerald-600 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            Hot
          </button>
          <button
            onClick={() => setSort('new')}
            className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
              sort === 'new' ? 'bg-emerald-600 text-white' : 'bg-white text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            New
          </button>
        </div>
      </div>

      {tag && (
        <p className="mt-3 text-sm text-neutral-600">
          Filtering by <span className="font-medium text-emerald-700">#{tag}</span>{' '}
          <button onClick={() => setTag(null)} className="text-neutral-400 hover:text-neutral-600">clear</button>
        </p>
      )}

      <div className="mt-4 space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
        ) : posts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-neutral-300 bg-white py-16 text-center">
            <Inbox className="h-8 w-8 text-neutral-300" />
            <p className="text-sm text-neutral-500">No posts yet. Be the first to start a discussion.</p>
            <Button asChild size="sm" variant="outline">
              <Link href="/submit">Create a post</Link>
            </Button>
          </div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              myVote={myVotes[post.id]}
              onVote={(v) => vote(post.id, v)}
              onFlag={() => flagPost(post)}
            />
          ))
        )}
      </div>
    </div>
  );
}
