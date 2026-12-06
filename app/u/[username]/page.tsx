'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { MessageSquare, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { timeAgo } from '@/components/post-card';
import type { Post, Profile } from '@/lib/types';

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { profile: me, refreshProfile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [member, setMember] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: p } = await supabase.from('profiles').select('*').eq('username', username).maybeSingle();
      setMember(p);
      if (p) {
        setDisplayName(p.display_name ?? '');
        setBio(p.bio ?? '');
        const { data: userPosts } = await supabase
          .from('posts')
          .select('*, category:categories(*)')
          .eq('author_id', p.id)
          .order('created_at', { ascending: false })
          .limit(20);
        setPosts(userPosts ?? []);
      }
      setLoading(false);
    })();
  }, [username]);

  async function save() {
    if (!member) return;
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName.trim() || null, bio: bio.trim() || null })
      .eq('id', member.id);
    setSaving(false);
    if (error) {
      toast({ title: 'Could not save profile', variant: 'destructive' });
    } else {
      setMember({ ...member, display_name: displayName.trim() || null, bio: bio.trim() || null });
      setEditing(false);
      await refreshProfile();
      toast({ title: 'Profile updated' });
    }
  }

  async function messageMember() {
    if (!me || !member) return;
    if (member.id === me.id) return;

    const { data: mine } = await supabase.from('room_members').select('room_id').eq('user_id', me.id);
    const { data: theirs } = await supabase.from('room_members').select('room_id').eq('user_id', member.id);
    const shared = (mine ?? []).filter((m) => (theirs ?? []).some((t) => t.room_id === m.room_id));
    if (shared.length > 0) { router.push('/chat'); return; }

    const { data: room, error } = await supabase
      .from('rooms').insert({ kind: 'dm', created_by: me.id }).select('*').single();
    if (error || !room) { toast({ title: 'Could not start conversation', variant: 'destructive' }); return; }
    await supabase.from('room_members').insert([
      { room_id: room.id, user_id: me.id },
      { room_id: room.id, user_id: member.id },
    ]);
    router.push('/chat');
  }

  if (loading) {
    return <div className="flex justify-center pt-16"><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></div>;
  }

  if (!member) {
    return <div className="pt-16 text-center text-neutral-500">Member not found.</div>;
  }

  const isMe = me?.id === member.id;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-emerald-600 text-lg font-medium text-white">
              {(member.display_name || member.username).slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-neutral-900">{member.display_name || member.username}</h1>
              {member.role !== 'member' && <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">{member.role}</Badge>}
            </div>
            <p className="text-sm text-neutral-500">@{member.username} · joined {timeAgo(member.created_at)}</p>
            {member.bio && <p className="mt-2 text-sm leading-relaxed text-neutral-700">{member.bio}</p>}

            <div className="mt-3 flex gap-2">
              {isMe ? (
                <Button size="sm" variant="outline" onClick={() => setEditing((e) => !e)}>
                  {editing ? 'Cancel' : 'Edit profile'}
                </Button>
              ) : (
                <Button size="sm" variant="outline" onClick={messageMember}>
                  <MessageSquare className="mr-1.5 h-3.5 w-3.5" /> Message
                </Button>
              )}
            </div>

            {editing && (
              <div className="mt-4 space-y-3 rounded-lg border border-neutral-200 p-3">
                <div className="space-y-1">
                  <Label htmlFor="dn">Display name</Label>
                  <Input id="dn" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={280}
                    placeholder="A short introduction" />
                </div>
                <Button size="sm" onClick={save} disabled={saving} className="bg-emerald-600 hover:bg-emerald-700">
                  {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Save
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-neutral-500">Recent posts</h2>
      <div className="mt-3 space-y-3">
        {posts.length === 0 ? (
          <p className="py-6 text-sm text-neutral-400">No posts yet.</p>
        ) : (
          posts.map((p) => (
            <Link key={p.id} href={`/post/${p.id}`}
              className="block rounded-xl border border-neutral-200 bg-white p-4 transition-shadow hover:shadow-sm">
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                {p.category && <Badge variant="secondary" className="bg-neutral-100 font-normal">{p.category.name}</Badge>}
                <span>{timeAgo(p.created_at)}</span>
              </div>
              <h3 className="mt-1 font-semibold text-neutral-900">{p.title}</h3>
              <p className="mt-0.5 line-clamp-2 text-sm text-neutral-600">{p.content}</p>
              <p className="mt-1.5 text-xs text-neutral-400">
                {p.score} points · {p.comment_count} comments
              </p>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
