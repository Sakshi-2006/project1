'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Hash, Send, Loader2, MessageSquarePlus, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { timeAgo } from '@/components/post-card';
import type { Message, Profile, Room, RoomMember } from '@/lib/types';

type PresenceRow = { presence_ref: string; user_id: string; username: string };

function useDebouncedCallback(fn: (isTyping: boolean) => void, delay: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return useCallback((isTyping: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => fn(isTyping), delay);
  }, [fn, delay]);
}

export default function ChatPage() {
  const { profile } = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [channels, setChannels] = useState<Room[]>([]);
  const [dms, setDms] = useState<Room[]>([]);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [onlineUsers, setOnlineUsers] = useState<Record<string, PresenceRow>>({});
  const [sending, setSending] = useState(false);
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [showNewDm, setShowNewDm] = useState(false);
  const [allMembers, setAllMembers] = useState<Profile[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // load room lists
  const loadRooms = useCallback(async () => {
    const { data: channelData } = await supabase
      .from('rooms').select('*').eq('kind', 'channel').order('name');
    setChannels(channelData ?? []);

    if (!profile) { setDms([]); return; }
    const { data: myMemberships } = await supabase
      .from('room_members').select('room_id').eq('user_id', profile.id);
    const roomIds = (myMemberships ?? []).map((m) => m.room_id);
    if (roomIds.length === 0) { setDms([]); return; }
    const { data: dmData } = await supabase
      .from('rooms').select('*').eq('kind', 'dm').in('id', roomIds).order('created_at');
    setDms(dmData ?? []);
  }, [profile]);

  useEffect(() => { loadRooms(); }, [loadRooms]);

  // pick first channel by default
  useEffect(() => {
    if (!activeRoom && channels.length > 0) setActiveRoom(channels[0]);
  }, [channels, activeRoom]);

  // members of active room (for DM title + channel member list)
  useEffect(() => {
    if (!activeRoom) return;
    setMembers([]);
    (async () => {
      const { data } = await supabase
        .from('room_members')
        .select('*, profile:profiles(*)')
        .eq('room_id', activeRoom.id);
      setMembers(data ?? []);
    })();
  }, [activeRoom]);

  // load messages + subscribe to realtime for active room
  useEffect(() => {
    if (!activeRoom) return;
    let cancelled = false;

    setMessages([]);
    setTypingUsers({});

    (async () => {
      const { data } = await supabase
        .from('messages')
        .select('*, author:profiles(*)')
        .eq('room_id', activeRoom.id)
        .order('created_at', { ascending: true })
        .limit(200);
      if (!cancelled && data) setMessages(data);
    })();

    const roomChannel = supabase
      .channel(`room:${activeRoom.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `room_id=eq.${activeRoom.id}` },
        (payload) => {
          const row = payload.new as Message;
          supabase.from('profiles').select('*').eq('id', row.author_id).maybeSingle()
            .then(({ data: author }) => {
              if (!cancelled) setMessages((ms) => (ms.some((m) => m.id === row.id) ? ms : [...ms, { ...row, author }]));
            });
        }
      )
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const { userId, username, isTyping } = payload as { userId: string; username: string; isTyping: boolean };
        if (userId === profile?.id) return;
        setTypingUsers((t) => {
          const next = { ...t };
          if (isTyping) next[userId] = username;
          else delete next[userId];
          return next;
        });
      })
      .on('presence', { event: 'sync' }, () => {
        const state = roomChannel.presenceState<PresenceRow>();
        const map: Record<string, PresenceRow> = {};
        Object.values(state).forEach((rows) => {
          rows.forEach((r) => { map[r.user_id] = r; });
        });
        setOnlineUsers(map);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && profile) {
          await roomChannel.track({
            user_id: profile.id,
            username: profile.display_name || profile.username,
          });
        }
      });

    return () => {
      cancelled = true;
      supabase.removeChannel(roomChannel);
    };
  }, [activeRoom, profile]);

  // scroll to bottom on new messages
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  const sendTypingSignal = useDebouncedCallback((isTyping: boolean) => {
    if (!activeRoom || !profile) return;
    void supabase.channel(`room:${activeRoom.id}`).send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: profile.id, username: profile.display_name || profile.username, isTyping },
    });
  }, 400);

  function onTextChange(v: string) {
    setText(v);
    sendTypingSignal(v.length > 0);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !activeRoom || !text.trim()) return;
    setSending(true);
    const body = text.trim();
    setText('');
    sendTypingSignal(false);

    const { data, error } = await supabase
      .from('messages')
      .insert({ room_id: activeRoom.id, body })
      .select('*, author:profiles(*)')
      .single();

    if (error || !data) {
      toast({ title: 'Message failed to send', variant: 'destructive' });
      setText(body);
    } else {
      setMessages((ms) => (ms.some((m) => m.id === data.id) ? ms : [...ms, data]));
    }
    setSending(false);
  }

  async function createChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const name = newChannelName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (name.length < 2) return;

    const { data, error } = await supabase
      .from('rooms')
      .insert({ kind: 'channel', name, slug: name, created_by: profile.id })
      .select('*')
      .single();

    if (error) {
      toast({ title: 'Could not create channel', description: 'That name may already exist.', variant: 'destructive' });
    } else if (data) {
      setChannels((c) => [...c, data].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')));
      setActiveRoom(data);
      setShowNewChannel(false);
      setNewChannelName('');
    }
  }

  async function startDm(other: Profile) {
    if (!profile) return;
    setShowNewDm(false);

    // find an existing dm between the two users
    const { data: mine } = await supabase.from('room_members').select('room_id').eq('user_id', profile.id);
    const { data: theirs } = await supabase.from('room_members').select('room_id').eq('user_id', other.id);
    const shared = (mine ?? []).filter((m) => (theirs ?? []).some((t) => t.room_id === m.room_id));
    if (shared.length > 0) {
      const { data: room } = await supabase.from('rooms').select('*').eq('id', shared[0].room_id).eq('kind', 'dm').maybeSingle();
      if (room) { setActiveRoom(room); await loadRooms(); return; }
    }

    // create dm room with both members
    const { data: room, error } = await supabase
      .from('rooms')
      .insert({ kind: 'dm', created_by: profile.id })
      .select('*')
      .single();
    if (error || !room) {
      toast({ title: 'Could not start conversation', variant: 'destructive' });
      return;
    }
    await supabase.from('room_members').insert([
      { room_id: room.id, user_id: profile.id },
      { room_id: room.id, user_id: other.id },
    ]);
    await supabase.from('notifications').insert({
      user_id: other.id,
      kind: 'dm',
      payload: { room_id: room.id, actor: profile.username },
    });
    await loadRooms();
    setActiveRoom(room);
  }

  useEffect(() => {
    if (!showNewDm) return;
    (async () => {
      const { data } = await supabase.from('profiles').select('*').order('username').limit(200);
      setAllMembers((data ?? []).filter((p) => p.id !== profile?.id));
    })();
  }, [showNewDm, profile]);

  const roomTitle = useMemo(() => {
    if (!activeRoom) return '';
    if (activeRoom.kind === 'channel') return `#${activeRoom.name}`;
    const other = members.find((m) => m.user_id !== profile?.id);
    return other?.profile?.display_name || other?.profile?.username || 'Direct message';
  }, [activeRoom, members, profile]);

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-16 text-center">
        <p className="text-neutral-500">Sign in to join the live chat.</p>
        <Button asChild size="sm" className="mt-4 bg-emerald-600 hover:bg-emerald-700">
          <a href="/login">Sign in</a>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-6xl gap-0 px-0 sm:gap-4 sm:px-4 sm:py-4">
      {/* sidebar */}
      <aside className="flex w-60 shrink-0 flex-col gap-4 overflow-y-auto border-r border-neutral-200 bg-white p-3 sm:rounded-xl sm:border">
        <div>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Channels</span>
            <button onClick={() => setShowNewChannel(true)} aria-label="New channel"
              className="rounded p-0.5 text-neutral-400 hover:text-emerald-700">
              <MessageSquarePlus className="h-4 w-4" />
            </button>
          </div>
          {channels.map((room) => (
            <button key={room.id} onClick={() => setActiveRoom(room)}
              className={cn(
                'block w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                activeRoom?.id === room.id ? 'bg-emerald-50 font-medium text-emerald-800' : 'text-neutral-700 hover:bg-neutral-100'
              )}>
              <Hash className="mr-1.5 inline h-3.5 w-3.5 text-neutral-400" />
              {room.name}
            </button>
          ))}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Direct messages</span>
            <button onClick={() => setShowNewDm(true)} aria-label="New conversation"
              className="rounded p-0.5 text-neutral-400 hover:text-emerald-700">
              <MessageSquarePlus className="h-4 w-4" />
            </button>
          </div>
          {dms.length === 0 ? (
            <p className="px-2 text-xs text-neutral-400">No conversations yet</p>
          ) : (
            dms.map((room) => {
              const otherId = (room.created_by === profile.id)
                ? members.find((m) => m.room_id === room.id && m.user_id !== profile.id)?.user_id
                : room.created_by;
              const online = otherId ? onlineUsers[otherId] : undefined;
              return (
                <button key={room.id} onClick={() => setActiveRoom(room)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                    activeRoom?.id === room.id ? 'bg-emerald-50 font-medium text-emerald-800' : 'text-neutral-700 hover:bg-neutral-100'
                  )}>
                  <span className={cn('h-2 w-2 shrink-0 rounded-full', online ? 'bg-emerald-500' : 'bg-neutral-300')} />
                  <span className="truncate">dm:{otherId ? otherId.slice(0, 8) : room.id.slice(0, 8)}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="mt-auto">
          <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">
            <Users className="h-3.5 w-3.5" />
            In this room
          </div>
          <div className="space-y-1">
            {members.map((m) => {
              const online = onlineUsers[m.user_id];
              return (
                <div key={m.id} className="flex items-center gap-2 px-2 py-0.5 text-sm text-neutral-700">
                  <span className={cn('h-2 w-2 rounded-full', online ? 'bg-emerald-500' : 'bg-neutral-300')} />
                  <span className="truncate">{m.profile?.display_name || m.profile?.username || 'unknown'}</span>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* chat pane */}
      <section className="flex min-w-0 flex-1 flex-col bg-white sm:rounded-xl sm:border sm:border-neutral-200">
        <div className="border-b border-neutral-200 px-4 py-3">
          <h1 className="font-semibold text-neutral-900">{roomTitle}</h1>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <p className="pt-10 text-center text-sm text-neutral-400">No messages yet. Say hello!</p>
          )}
          {messages.map((m) => {
            const mine = m.author_id === profile.id;
            const authorName = m.author?.display_name || m.author?.username || 'unknown';
            return (
              <div key={m.id} className={cn('flex gap-2.5', mine && 'flex-row-reverse')}>
                <Avatar className="h-7 w-7 shrink-0">
                  <AvatarFallback className="bg-neutral-200 text-[10px] text-neutral-700">
                    {authorName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className={cn('max-w-[75%]', mine && 'text-right')}>
                  <div className="text-xs text-neutral-500">
                    <span className="font-medium text-neutral-700">{authorName}</span> · {timeAgo(m.created_at)}
                  </div>
                  <div className={cn(
                    'mt-0.5 inline-block whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed',
                    mine ? 'bg-emerald-600 text-white' : 'bg-neutral-100 text-neutral-900'
                  )}>
                    {m.body}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {Object.keys(typingUsers).length > 0 && (
          <p className="px-4 pb-1 text-xs italic text-neutral-400">
            {Object.values(typingUsers).join(', ')} {Object.keys(typingUsers).length === 1 ? 'is' : 'are'} typing…
          </p>
        )}

        <form onSubmit={send} className="flex gap-2 border-t border-neutral-200 p-3">
          <Input
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={`Message ${roomTitle}`}
            maxLength={4000}
            className="flex-1"
          />
          <Button type="submit" size="icon" disabled={sending || !text.trim()} aria-label="Send"
            className="bg-emerald-600 hover:bg-emerald-700">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </section>

      {/* new channel dialog */}
      <Dialog open={showNewChannel} onOpenChange={setShowNewChannel}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>New channel</DialogTitle></DialogHeader>
          <form onSubmit={createChannel} className="space-y-3">
            <Input value={newChannelName} onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="e.g. design-talk" minLength={2} maxLength={30} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowNewChannel(false)}>Cancel</Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* new dm dialog */}
      <Dialog open={showNewDm} onOpenChange={setShowNewDm}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Start a conversation</DialogTitle></DialogHeader>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {allMembers.map((p) => (
              <button key={p.id} onClick={() => startDm(p)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-neutral-100">
                <Avatar className="h-6 w-6">
                  <AvatarFallback className="bg-neutral-200 text-[9px] text-neutral-700">
                    {(p.display_name || p.username).slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="text-neutral-800">{p.display_name || p.username}</span>
                <span className="text-xs text-neutral-400">@{p.username}</span>
              </button>
            ))}
            {allMembers.length === 0 && <p className="p-4 text-center text-sm text-neutral-400">No other members yet.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
