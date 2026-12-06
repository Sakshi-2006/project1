'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { timeAgo } from '@/components/post-card';
import type { Notification } from '@/lib/types';

function describe(n: Notification): { text: string; href: string } {
  const actor = (n.payload?.actor as string) || 'someone';
  switch (n.kind) {
    case 'reply':
      return { text: `${actor} replied to your post`, href: `/post/${n.payload?.post_id ?? ''}` };
    case 'mention':
      return { text: `${actor} mentioned you`, href: `/post/${n.payload?.post_id ?? ''}` };
    case 'dm':
      return { text: `${actor} started a conversation with you`, href: '/chat' };
    default:
      return { text: `${actor} sent you a system message`, href: '/' };
  }
}

export default function NotificationsPage() {
  const { profile, loading: authLoading } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profile) { setLoading(false); return; }
    (async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(50);
      setItems(data ?? []);
      setLoading(false);
      await supabase.from('notifications').update({ seen: true }).eq('user_id', profile.id).eq('seen', false);
    })();
  }, [profile]);

  if (authLoading) {
    return <div className="flex justify-center pt-16"><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></div>;
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-16 text-center">
        <p className="text-neutral-500">Sign in to see your notifications.</p>
        <Button asChild size="sm" className="mt-4 bg-emerald-600 hover:bg-emerald-700">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-6">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Notifications</h1>

      <div className="mt-4 space-y-2">
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></div>
        ) : items.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
              <Bell className="h-8 w-8 text-neutral-300" />
              <p className="text-sm text-neutral-500">Nothing yet. Replies and messages will show up here.</p>
            </CardContent>
          </Card>
        ) : (
          items.map((n) => {
            const { text, href } = describe(n);
            return (
              <Link key={n.id} href={href}
                className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 transition-shadow hover:shadow-sm">
                <span className={`h-2 w-2 shrink-0 rounded-full ${n.seen ? 'bg-neutral-200' : 'bg-emerald-500'}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-neutral-800">{text}</p>
                  <p className="text-xs text-neutral-400">{timeAgo(n.created_at)}</p>
                </div>
                <Check className="h-4 w-4 shrink-0 text-transparent" />
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
