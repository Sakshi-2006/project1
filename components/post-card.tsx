'use client';

import Link from 'next/link';
import { ChevronUp, ChevronDown, MessageSquare, Flag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { Post } from '@/lib/types';

export function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function PostCard({
  post,
  myVote,
  onVote,
  onFlag,
}: {
  post: Post;
  myVote?: number | null;
  onVote?: (value: 1 | -1) => void;
  onFlag?: () => void;
}) {
  const authorName = post.author?.display_name || post.author?.username || 'unknown';

  return (
    <article className="group flex gap-3 rounded-xl border border-neutral-200 bg-white p-4 transition-shadow hover:shadow-sm">
      <div className="flex w-10 flex-col items-center gap-0.5">
        <button
          onClick={() => onVote?.(1)}
          aria-label="Upvote"
          className={`rounded p-0.5 transition-colors ${
            myVote === 1 ? 'text-emerald-600' : 'text-neutral-400 hover:text-emerald-600'
          }`}
        >
          <ChevronUp className="h-5 w-5" />
        </button>
        <span className={`text-sm font-semibold tabular-nums ${post.score > 0 ? 'text-emerald-700' : 'text-neutral-700'}`}>
          {post.score}
        </span>
        <button
          onClick={() => onVote?.(-1)}
          aria-label="Downvote"
          className={`rounded p-0.5 transition-colors ${
            myVote === -1 ? 'text-red-500' : 'text-neutral-400 hover:text-red-500'
          }`}
        >
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
          {post.category && (
            <Badge variant="secondary" className="bg-neutral-100 font-normal">
              {post.category.name}
            </Badge>
          )}
          <span>
            by <span className="font-medium text-neutral-700">{authorName}</span> · {timeAgo(post.created_at)}
          </span>
        </div>

        <Link href={`/post/${post.id}`} className="mt-1 block">
          <h2 className="font-semibold leading-snug text-neutral-900 group-hover:text-emerald-700">
            {post.title}
          </h2>
        </Link>

        <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{post.content}</p>

        {post.tags && post.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {post.tags.map((tag) => (
              <Link key={tag.id} href={`/?tag=${tag.slug}`}>
                <Badge variant="outline" className="text-[11px] font-normal text-neutral-500 hover:border-emerald-400 hover:text-emerald-700">
                  #{tag.name}
                </Badge>
              </Link>
            ))}
          </div>
        )}

        <div className="mt-2 flex items-center gap-4 text-xs text-neutral-500">
          <Link href={`/post/${post.id}`} className="inline-flex items-center gap-1 hover:text-emerald-700">
            <MessageSquare className="h-3.5 w-3.5" />
            {post.comment_count} {post.comment_count === 1 ? 'comment' : 'comments'}
          </Link>
          {onFlag && (
            <button onClick={onFlag} className="inline-flex items-center gap-1 hover:text-red-600">
              <Flag className="h-3.5 w-3.5" />
              Report
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
