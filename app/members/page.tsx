'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MessageSquare, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import type { Profile } from '@/lib/types';

export default function MembersPage() {
  const { profile: me } = useAuth();
  const router = useRouter();
  const [members, setMembers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => { setMembers(data ?? []); setLoading(false); });
  }, []);

  async function messageMember(p: Profile) {
    if (!me) { router.push('/login'); return; }
    if (p.id === me.id) return;

    const { data: mine } = await supabase.from('room_members').select('room_id').eq('user_id', me.id);
    const { data: theirs } = await supabase.from('room_members').select('room_id').eq('user_id', p.id);
    const shared = (mine ?? []).filter((m) => (theirs ?? []).some((t) => t.room_id === m.room_id));
    if (shared.length > 0) {
      const { data: room } = await supabase.from('rooms').select('id').eq('id', shared[0].room_id).eq('kind', 'dm').maybeSingle();
      if (room) { router.push('/chat'); return; }
    }

    const { data: room, error } = await supabase
      .from('rooms').insert({ kind: 'dm', created_by: me.id }).select('*').single();
    if (error || !room) return;
    await supabase.from('room_members').insert([
      { room_id: room.id, user_id: me.id },
      { room_id: room.id, user_id: p.id },
    ]);
    router.push('/chat');
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Members</h1>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)
        ) : members.map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-emerald-600 text-xs font-medium text-white">
                {(p.display_name || p.username).slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <Link href={`/u/${p.username}`} className="block truncate text-sm font-medium text-neutral-900 hover:text-emerald-700">
                {p.display_name || p.username}
              </Link>
              <p className="truncate text-xs text-neutral-500">@{p.username}</p>
            </div>
            {p.role !== 'member' && (
              <Badge variant="secondary" className="bg-amber-100 text-amber-800">{p.role}</Badge>
            )}
            {p.id !== me?.id && (
              <button onClick={() => messageMember(p)} aria-label={`Message ${p.username}`}
                className="rounded-md p-2 text-neutral-400 transition-colors hover:bg-emerald-50 hover:text-emerald-700">
                <MessageSquare className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
