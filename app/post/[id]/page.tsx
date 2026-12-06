'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronUp, ChevronDown, Flag, Trash2, Loader2, ArrowLeft } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { timeAgo } from '@/components/post-card';
import type { Comment, Post, Vote } from '@/lib/types';

type CommentNode = Comment & { replies: CommentNode[] };

function buildTree(flat: Comment[]): CommentNode[] {
  const map = new Map<string, CommentNode>();
  flat.forEach((c) => map.set(c.id, { ...c, replies: [] }));
  const roots: CommentNode[] = [];
  flat.forEach((c) => {
    const node = map.get(c.id)!;
    if (c.parent_id && map.has(c.parent_id)) {
      map.get(c.parent_id)!.replies.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

function CommentForm({ postId, parentId, onDone, onCancel }: {
  postId: string;
  parentId?: string | null;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!profile) { router.push('/login'); return; }
    if (!text.trim()) return;
    setBusy(true);
    const { data, error } = await supabase
      .from('comments')
      .insert({ post_id: postId, parent_id: parentId ?? null, content: text.trim() })
      .select('*, author:profiles(*)')
      .single();

    if (error || !data) {
      toast({ title: 'Could not post comment', variant: 'destructive' });
    } else {
      const { data: postData } = await supabase.from('posts').select('author_id').eq('id', postId).maybeSingle();
      if (postData && postData.author_id !== profile.id) {
        await supabase.from('notifications').insert({
          user_id: postData.author_id,
          kind: 'reply',
          payload: { comment_id: data.id, post_id: postId, actor: profile.username },
        });
      }
      setText('');
      onDone();
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={profile ? 'Write a comment…' : 'Sign in to comment'}
        rows={parentId ? 3 : 4}
        maxLength={10000}
      />
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>}
        <Button size="sm" onClick={submit} disabled={busy || !text.trim()} className="bg-emerald-600 hover:bg-emerald-700">
          {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {parentId ? 'Reply' : 'Comment'}
        </Button>
      </div>
    </div>
  );
}

function CommentItem({ node, postId, myVotes, onVote, depth = 0 }: {
  node: CommentNode;
  postId: string;
  myVotes: Record<string, number>;
  onVote: (commentId: string, value: 1 | -1) => void;
  depth?: number;
}) {
  const { profile } = useAuth();
  const [replying, setReplying] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const authorName = node.author?.display_name || node.author?.username || 'unknown';
  const isMod = profile?.role === 'mod' || profile?.role === 'admin';
  const canDelete = profile?.id === node.author_id || isMod;

  async function remove() {
    const { error } = await supabase.from('comments').delete().eq('id', node.id);
    if (!error) window.location.reload();
  }

  return (
    <div className={depth > 0 ? 'ml-4 border-l border-neutral-200 pl-4' : ''}>
      <div className="py-3">
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <Avatar className="h-5 w-5">
            <AvatarFallback className="bg-neutral-200 text-[9px] text-neutral-700">
              {authorName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="font-medium text-neutral-700">{authorName}</span>
          <span>· {timeAgo(node.created_at)}</span>
          {node.replies.length > 0 && (
            <button onClick={() => setCollapsed((c) => !c)} className="text-emerald-700 hover:underline">
              {collapsed ? `show ${node.replies.length} repl${node.replies.length === 1 ? 'y' : 'ies'}` : 'collapse'}
            </button>
          )}
        </div>

        {!collapsed && (
          <>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">{node.content}</p>
            <div className="mt-1.5 flex items-center gap-3 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1">
                <button
                  onClick={() => onVote(node.id, 1)}
                  aria-label="Upvote comment"
                  className={myVotes[node.id] === 1 ? 'text-emerald-600' : 'hover:text-emerald-600'}
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <span className="tabular-nums font-medium text-neutral-700">{node.score}</span>
                <button
                  onClick={() => onVote(node.id, -1)}
                  aria-label="Downvote comment"
                  className={myVotes[node.id] === -1 ? 'text-red-500' : 'hover:text-red-500'}
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </span>
              {profile && (
                <button onClick={() => setReplying((r) => !r)} className="hover:text-emerald-700">reply</button>
              )}
              {canDelete && (
                <button onClick={remove} className="inline-flex items-center gap-1 hover:text-red-600">
                  <Trash2 className="h-3 w-3" /> delete
                </button>
              )}
            </div>
            {replying && (
              <div className="mt-2">
                <CommentForm postId={postId} parentId={node.id} onDone={() => { setReplying(false); window.location.reload(); }} onCancel={() => setReplying(false)} />
              </div>
            )}
            {node.replies.length > 0 && !collapsed && (
              <div className="mt-1">
                {node.replies.map((r) => (
                  <CommentItem key={r.id} node={r} postId={postId} myVotes={myVotes} onVote={onVote} depth={depth + 1} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [myCommentVotes, setMyCommentVotes] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: postData } = await supabase
      .from('posts')
      .select('*, author:profiles(*), category:categories(*), tags:post_tags(tag:tags(*))')
      .eq('id', id)
      .maybeSingle();
    if (postData) setPost({ ...postData, tags: (postData.tags ?? []).map((t: any) => t.tag).filter(Boolean) });

    const { data: commentData } = await supabase
      .from('comments')
      .select('*, author:profiles(*)')
      .eq('post_id', id)
      .order('created_at');
    setComments(commentData ?? []);
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      const { data: pv } = await supabase.from('votes').select('value').eq('user_id', profile.id).eq('post_id', id).maybeSingle();
      setMyVote(pv?.value ?? null);
      const { data: cv } = await supabase
        .from('votes').select('comment_id, value').eq('user_id', profile.id).not('comment_id', 'is', null);
      const map: Record<string, number> = {};
      ((cv ?? []) as Vote[]).forEach((v) => { if (v.comment_id) map[v.comment_id] = v.value; });
      setMyCommentVotes(map);
    })();
  }, [profile, id]);

  async function votePost(value: 1 | -1) {
    if (!profile || !post) { router.push('/login'); return; }
    if (myVote === value) {
      await supabase.from('votes').delete().eq('user_id', profile.id).eq('post_id', id);
      setPost({ ...post, score: post.score - value });
      setMyVote(null);
    } else if (myVote) {
      await supabase.from('votes').update({ value }).eq('user_id', profile.id).eq('post_id', id);
      setPost({ ...post, score: post.score + (value - myVote) });
      setMyVote(value);
    } else {
      await supabase.from('votes').insert({ post_id: id, value });
      setPost({ ...post, score: post.score + value });
      setMyVote(value);
    }
  }

  async function voteComment(commentId: string, value: 1 | -1) {
    if (!profile) { router.push('/login'); return; }
    const existing = myCommentVotes[commentId];
    if (existing === value) {
      await supabase.from('votes').delete().eq('user_id', profile.id).eq('comment_id', commentId);
      setMyCommentVotes((m) => { const n = { ...m }; delete n[commentId]; return n; });
      setComments((cs) => cs.map((c) => (c.id === commentId ? { ...c, score: c.score - value } : c)));
    } else if (existing) {
      await supabase.from('votes').update({ value }).eq('user_id', profile.id).eq('comment_id', commentId);
      setComments((cs) => cs.map((c) => (c.id === commentId ? { ...c, score: c.score + (value - existing) } : c)));
      setMyCommentVotes((m) => ({ ...m, [commentId]: value }));
    } else {
      await supabase.from('votes').insert({ comment_id: commentId, value });
      setComments((cs) => cs.map((c) => (c.id === commentId ? { ...c, score: c.score + value } : c)));
      setMyCommentVotes((m) => ({ ...m, [commentId]: value }));
    }
  }

  async function flagPost() {
    if (!profile) { router.push('/login'); return; }
    const reason = window.prompt('Why are you reporting this post? (min 3 characters)');
    if (!reason || reason.trim().length < 3) return;
    const { error } = await supabase.from('flags').insert({ post_id: id, reason: reason.trim() });
    if (error) toast({ title: 'Could not submit report', variant: 'destructive' });
    else toast({ title: 'Report submitted' });
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-6">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-40 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-16 text-center">
        <p className="text-neutral-500">This post could not be found.</p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href="/"><ArrowLeft className="mr-1.5 h-4 w-4" />Back to forum</Link>
        </Button>
      </div>
    );
  }

  const authorName = post.author?.display_name || post.author?.username || 'unknown';
  const canDelete = profile?.id === post.author_id || profile?.role === 'mod' || profile?.role === 'admin';
  const tree = buildTree(comments);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2 text-neutral-500">
        <Link href="/"><ArrowLeft className="mr-1.5 h-4 w-4" />Back to forum</Link>
      </Button>

      <article className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
          {post.category && <Badge variant="secondary" className="bg-neutral-100 font-normal">{post.category.name}</Badge>}
          <span>by <span className="font-medium text-neutral-700">{authorName}</span> · {timeAgo(post.created_at)}</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-neutral-900">{post.title}</h1>
        {post.tags && post.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {post.tags.map((t) => (
              <Badge key={t.id} variant="outline" className="text-[11px] font-normal text-neutral-500">#{t.name}</Badge>
            ))}
          </div>
        )}
        <div className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-neutral-800">{post.content}</div>
        <div className="mt-5 flex items-center gap-4 border-t border-neutral-100 pt-4 text-sm">
          <span className="inline-flex items-center gap-1">
            <button onClick={() => votePost(1)} aria-label="Upvote"
              className={`rounded p-1 ${myVote === 1 ? 'text-emerald-600' : 'text-neutral-400 hover:text-emerald-600'}`}>
              <ChevronUp className="h-5 w-5" />
            </button>
            <span className="font-semibold tabular-nums text-neutral-900">{post.score}</span>
            <button onClick={() => votePost(-1)} aria-label="Downvote"
              className={`rounded p-1 ${myVote === -1 ? 'text-red-500' : 'text-neutral-400 hover:text-red-500'}`}>
              <ChevronDown className="h-5 w-5" />
            </button>
          </span>
          <button onClick={flagPost} className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-red-600">
            <Flag className="h-3.5 w-3.5" /> Report
          </button>
          {canDelete && (
            <button
              onClick={async () => {
                await supabase.from('posts').delete().eq('id', id);
                router.push('/');
              }}
              className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete post
            </button>
          )}
        </div>
      </article>

      <section className="mt-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          {comments.length} {comments.length === 1 ? 'Comment' : 'Comments'}
        </h2>
        <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-4">
          {profile ? (
            <CommentForm postId={id} onDone={() => load()} />
          ) : (
            <p className="text-sm text-neutral-500">
              <Link href="/login" className="font-medium text-emerald-700 hover:underline">Sign in</Link> to join the discussion.
            </p>
          )}
        </div>
        <div className="mt-2 divide-y divide-neutral-100">
          {tree.map((node) => (
            <CommentItem key={node.id} node={node} postId={id} myVotes={myCommentVotes} onVote={voteComment} />
          ))}
        </div>
      </section>
    </div>
  );
}
