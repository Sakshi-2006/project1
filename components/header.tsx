'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MessagesSquare, Bell, Search, LogOut, User as UserIcon, Shield, Loader2 } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { supabase } from '@/lib/supabase';
import type { Notification } from '@/lib/types';

export function Header() {
  const { profile, loading, signOut } = useAuth();
  const router = useRouter();
  const [unseen, setUnseen] = useState(0);

  useEffect(() => {
    if (!profile) return;
    const channel = supabase
      .channel('header-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        () => setUnseen((n) => n + 1)
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile]);

  async function clearBadge() {
    if (!profile) return;
    await supabase
      .from('notifications')
      .update({ seen: true })
      .eq('user_id', profile.id)
      .eq('seen', false);
    setUnseen(0);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold text-neutral-900">
          <MessagesSquare className="h-5 w-5 text-emerald-600" />
          <span>Circle</span>
        </Link>

        <nav className="hidden items-center gap-1 sm:flex">
          <Button asChild variant="ghost" size="sm">
            <Link href="/">Forum</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/chat">Chat</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/members">Members</Link>
          </Button>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="ghost" size="icon" aria-label="Search">
            <Link href="/search">
              <Search className="h-4 w-4" />
            </Link>
          </Button>

          {profile && (
            <Button asChild variant="ghost" size="icon" className="relative" aria-label="Notifications" onClick={() => clearBadge()}>
              <Link href="/notifications">
                <Bell className="h-4 w-4" />
                {unseen > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-600" />
                )}
              </Link>
            </Button>
          )}

          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />
          ) : profile ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-full outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-emerald-600">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-emerald-600 text-xs font-medium text-white">
                      {(profile.display_name || profile.username).slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => router.push(`/u/${profile.username}`)}>
                  <UserIcon className="mr-2 h-4 w-4" />
                  {profile.username}
                </DropdownMenuItem>
                {(profile.role === 'mod' || profile.role === 'admin') && (
                  <DropdownMenuItem onClick={() => router.push('/moderation')}>
                    <Shield className="mr-2 h-4 w-4" />
                    Moderation
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700">
              <Link href="/login">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
      <nav className="flex items-center gap-1 border-t border-neutral-100 px-4 py-1.5 sm:hidden">
        <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
          <Link href="/">Forum</Link>
        </Button>
        <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
          <Link href="/chat">Chat</Link>
        </Button>
        <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
          <Link href="/members">Members</Link>
        </Button>
      </nav>
    </header>
  );
}
