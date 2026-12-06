'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Flag as FlagIcon, Check, X, Loader2, ShieldOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { timeAgo } from '@/components/post-card';
import type { Comment, Flag, Post } from '@/lib/types';

type FlagRow = Flag & {
  post: Post | null;
  comment: (Comment & { post_id: string }) | null;
};

export default function ModerationPage() {
  const { profile, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<FlagRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [{ data: flagData }, { data: posts }, { data: comments }] = await Promise.all([
      supabase.from('flags').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('posts').select('*'),
      supabase.from('comments').select('*'),
    ]);

    const postMap = new Map((posts ?? []).map((p: Post) => [p.id, p]));
    const commentMap = new Map((comments ?? []).map((c: Comment) => [c.id, c]));

    const resolved: FlagRow[] = (flagData ?? []).map((f: any) => ({
      ...f,
      post: f.post_id ? postMap.get(f.post_id) ?? null : null,
      comment: f.comment_id ? commentMap.get(f.comment_id) ?? null : null,
    }));
    setRows(resolved);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (profile && (profile.role === 'mod' || profile.role === 'admin')) {
      load();
    } else {
      setLoading(false);
    }
  }, [profile, authLoading, load]);

  async function resolve(flagId: string, status: 'approved' | 'rejected') {
    const flag = rows.find((r) => r.id === flagId);
    const { error } = await supabase.from('flags').update({ status }).eq('id', flagId);
    if (error) {
      toast({ title: 'Could not update flag', variant: 'destructive' });
      return;
    }
    if (status === 'approved' && flag) {
      if (flag.post_id) await supabase.from('posts').delete().eq('id', flag.post_id);
      if (flag.comment_id) await supabase.from('comments').delete().eq('id', flag.comment_id);
    }
    setRows((rs) => rs.map((r) => (r.id === flagId ? { ...r, status } : r)));
    toast({ title: status === 'approved' ? 'Content removed' : 'Flag dismissed' });
  }

  if (authLoading || loading) {
    return <div className="flex justify-center pt-16"><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></div>;
  }

  if (!profile || (profile.role !== 'mod' && profile.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-16 text-center">
        <ShieldOff className="mx-auto h-8 w-8 text-neutral-300" />
        <p className="mt-3 text-neutral-500">Only moderators can view this page.</p>
        <Button asChild size="sm" variant="outline" className="mt-4">
          <Link href="/">Back to forum</Link>
        </Button>
      </div>
    );
  }

  const pending = rows.filter((r) => r.status === 'pending');
  const resolved = rows.filter((r) => r.status !== 'pending');

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Moderation queue</h1>

      <h2 className="mt-5 text-sm font-semibold uppercase tracking-wide text-neutral-500">
        Pending ({pending.length})
      </h2>
      <div className="mt-3 space-y-3">
        {pending.length === 0 && <p className="text-sm text-neutral-400">Queue is clear.</p>}
        {pending.map((f) => (
          <Card key={f.id}>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                <FlagIcon className="h-3.5 w-3.5 text-amber-500" />
                <span>reported {timeAgo(f.created_at)} · reason: <span className="text-neutral-800">{f.reason}</span></span>
              </div>
              {f.post && (
                <div className="rounded-lg bg-neutral-50 p-3">
                  <p className="text-xs uppercase tracking-wide text-neutral-400">Post</p>
                  <Link href={`/post/${f.post.id}`} className="font-medium text-neutral-900 hover:text-emerald-700">
                    {f.post.title}
                  </Link>
                  <p className="mt-0.5 line-clamp-3 text-sm text-neutral-600">{f.post.content}</p>
                </div>
              )}
              {f.comment && (
                <div className="rounded-lg bg-neutral-50 p-3">
                  <p className="text-xs uppercase tracking-wide text-neutral-400">Comment</p>
                  <Link href={`/post/${f.comment.post_id}`} className="text-sm text-neutral-800 hover:text-emerald-700">
                    {f.comment.content.slice(0, 200)}
                  </Link>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => resolve(f.id, 'rejected')}>
                  <X className="mr-1.5 h-3.5 w-3.5" /> Dismiss
                </Button>
                <Button size="sm" variant="destructive" onClick={() => resolve(f.id, 'approved')}>
                  <Check className="mr-1.5 h-3.5 w-3.5" /> Remove content
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {resolved.length > 0 && (
        <>
          <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-neutral-500">Recently resolved</h2>
          <div className="mt-3 space-y-2">
            {resolved.slice(0, 10).map((f) => (
              <div key={f.id} className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white p-3 text-sm">
                <Badge variant="secondary" className={f.status === 'approved' ? 'bg-red-100 text-red-700' : 'bg-neutral-100 text-neutral-600'}>
                  {f.status}
                </Badge>
                <span className="truncate text-neutral-600">{f.post?.title ?? f.comment?.content ?? 'content'}</span>
                <span className="ml-auto shrink-0 text-xs text-neutral-400">{timeAgo(f.created_at)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
