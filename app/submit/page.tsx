'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import type { Category, Tag } from '@/lib/types';

export default function SubmitPage() {
  const router = useRouter();
  const { profile } = useAuth();
  const { toast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('categories').select('*').order('name').then(({ data }) => {
      setCategories(data ?? []);
      if (data && data.length > 0) setCategoryId(data[0].id);
    });
    supabase.from('tags').select('*').order('name').then(({ data }) => setTags(data ?? []));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data: post, error } = await supabase
      .from('posts')
      .insert({ title: title.trim(), content: content.trim(), category_id: categoryId })
      .select('id')
      .single();

    if (error || !post) {
      toast({ title: 'Could not create post', description: 'Check that the title is at least 3 characters.', variant: 'destructive' });
      setBusy(false);
      return;
    }

    if (selectedTags.length > 0) {
      await supabase.from('post_tags').insert(selectedTags.map((tagId) => ({ post_id: post.id, tag_id: tagId })));
    }

    toast({ title: 'Post published' });
    router.push(`/post/${post.id}`);
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-16 text-center">
        <p className="text-neutral-500">You need an account to post.</p>
        <Button asChild size="sm" className="mt-4 bg-emerald-600 hover:bg-emerald-700">
          <a href="/login">Sign in</a>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Create a post</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => setCategoryId(c.id)}
                    className={`rounded-full px-3 py-1 text-sm transition-colors ${
                      categoryId === c.id ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                required
                minLength={3}
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="A clear, descriptive title"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="content">Content</Label>
              <Textarea
                id="content"
                required
                rows={10}
                maxLength={20000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your post. Markdown-style formatting works: **bold**, *italic*, `code`, and > quotes."
              />
              <p className="text-xs text-neutral-400">{content.length}/20,000</p>
            </div>

            <div className="space-y-1.5">
              <Label>Tags (optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const selected = selectedTags.includes(t.id);
                  return (
                    <button type="button" key={t.id}
                      onClick={() => setSelectedTags((s) => (selected ? s.filter((x) => x !== t.id) : [...s, t.id]))}>
                      <Badge
                        variant="outline"
                        className={`cursor-pointer transition-colors ${
                          selected ? 'border-emerald-600 bg-emerald-600 text-white' : 'text-neutral-500 hover:border-emerald-400'
                        }`}
                      >
                        #{t.name}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>

            <Button type="submit" disabled={busy} className="w-full bg-emerald-600 hover:bg-emerald-700">
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Publish post
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
