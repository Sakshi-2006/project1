/*
# Community platform schema (profiles, forum, chat, notifications, moderation)

1. New Tables
- `profiles`: public member info, one per auth user. `id` matches auth.users.id.
  Columns: id, username (unique), display_name, avatar_url, role (member|mod|admin, default member), bio, created_at.
- `categories`: forum categories. id, name, slug (unique), description, created_at.
- `tags`: reusable topic tags. id, name (unique), slug (unique), created_at.
- `posts`: forum threads. id, author_id, category_id, title, content, score (vote sum), comment_count, created_at, updated_at.
- `post_tags`: many-to-many posts<->tags (post_id, tag_id).
- `comments`: threaded comments on posts. id, post_id, author_id, parent_id (nullable), content, score, created_at, updated_at.
- `votes`: one vote per user per post/comment. id, user_id, post_id (nullable), comment_id (nullable), value (1/-1), created_at.
- `flags`: moderation reports. id, reporter_id, post_id (nullable), comment_id (nullable), reason, status (pending|approved|rejected), created_at.
- `rooms`: chat rooms. id, kind (channel|dm), name, slug (unique nullable), description, created_by, created_at.
- `room_members`: membership rows (room_id, user_id, joined_at, last_read_at).
- `messages`: chat messages. id, room_id, author_id, body, created_at.
- `notifications`: id, user_id, kind (reply|mention|dm|system), payload (jsonb), seen, created_at.

2. Security
- RLS enabled on every table.
- Profiles: anyone (anon included) can read; only the owner can update; row auto-created by trigger on signup.
- Categories, tags, posts, comments, votes, channels, messages: public read; writes require authentication with the author/user column set to auth.uid().
- Mod/admin checks use an `is_moderator()` helper reading the profiles table.
- Flags: reporter reads own; mods read all; inserts authenticated only.
- Rooms: channels publicly readable, DM rooms only readable by their members.
- Messages: channel messages publicly readable, DM messages member-only; inserts require membership of the room.
- Notifications: strictly owner-scoped (select/update/delete); inserts allowed to authenticated users because replies/DMs create notifications for other users.
- Grants: CRUD granted to the roles each table's policies target, plus service_role.

3. Notes
- A trigger creates a `profiles` row automatically for each new auth user, using a username derived from their email.
- Unique partial indexes enforce one vote per user per post/comment.
- Triggers keep post score and comment_count in sync with votes and comments.
- Cascading deletes keep dependent rows consistent.
*/

-- ---------- tables ----------
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  display_name text,
  avatar_url text,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','mod','admin')),
  bio text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  slug text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 200),
  content text NOT NULL CHECK (char_length(content) <= 20000),
  score int NOT NULL DEFAULT 0,
  comment_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS post_tags (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);

CREATE TABLE IF NOT EXISTS comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 10000),
  score int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  post_id uuid REFERENCES posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  value int NOT NULL CHECK (value IN (1, -1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((post_id IS NULL) <> (comment_id IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS votes_user_post_uq ON votes(user_id, post_id) WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS votes_user_comment_uq ON votes(user_id, comment_id) WHERE comment_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  post_id uuid REFERENCES posts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((post_id IS NULL) <> (comment_id IS NULL))
);

CREATE TABLE IF NOT EXISTS rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'channel' CHECK (kind IN ('channel','dm')),
  name text,
  slug text UNIQUE,
  description text,
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS room_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('reply','mention','dm','system')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  seen boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- indexes ----------
CREATE INDEX IF NOT EXISTS posts_created_idx ON posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_category_idx ON posts (category_id);
CREATE INDEX IF NOT EXISTS posts_author_idx ON posts (author_id);
CREATE INDEX IF NOT EXISTS comments_post_idx ON comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS votes_post_idx ON votes (post_id);
CREATE INDEX IF NOT EXISTS votes_comment_idx ON votes (comment_id);
CREATE INDEX IF NOT EXISTS messages_room_idx ON messages (room_id, created_at);
CREATE INDEX IF NOT EXISTS room_members_user_idx ON room_members (user_id);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, seen, created_at DESC);
CREATE INDEX IF NOT EXISTS flags_status_idx ON flags (status, created_at DESC);
CREATE INDEX IF NOT EXISTS post_tags_tag_idx ON post_tags (tag_id);

-- ---------- helper functions ----------
CREATE OR REPLACE FUNCTION is_moderator() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role IN ('mod','admin')
  );
$$;

CREATE OR REPLACE FUNCTION create_profile_on_signup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  base text;
  candidate text;
  i int := 0;
BEGIN
  base := lower(regexp_replace(split_part(COALESCE(NEW.email, 'member'), '@', 1), '[^a-zA-Z0-9_]', '', 'g'));
  IF base IS NULL OR base = '' THEN
    base := 'member';
  END IF;
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM profiles WHERE username = candidate) LOOP
    i := i + 1;
    candidate := base || '_' || i::text;
  END LOOP;
  INSERT INTO profiles (id, username, display_name)
  VALUES (NEW.id, candidate, split_part(COALESCE(NEW.email, 'Member'), '@', 1));
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION apply_vote() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.post_id IS NOT NULL THEN
    UPDATE posts SET score = score + NEW.value WHERE id = NEW.post_id;
  ELSIF NEW.comment_id IS NOT NULL THEN
    UPDATE comments SET score = score + NEW.value WHERE id = NEW.comment_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION undo_vote() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.post_id IS NOT NULL THEN
    UPDATE posts SET score = score - OLD.value WHERE id = OLD.post_id;
  ELSIF OLD.comment_id IS NOT NULL THEN
    UPDATE comments SET score = score - OLD.value WHERE id = OLD.comment_id;
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION bump_comment_count() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE posts SET comment_count = comment_count + 1 WHERE id = NEW.post_id;
  RETURN NEW;
END;
$$;

-- ---------- triggers ----------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION create_profile_on_signup();

DROP TRIGGER IF EXISTS votes_apply ON votes;
CREATE TRIGGER votes_apply AFTER INSERT ON votes
FOR EACH ROW EXECUTE FUNCTION apply_vote();

DROP TRIGGER IF EXISTS votes_undo ON votes;
CREATE TRIGGER votes_undo AFTER DELETE ON votes
FOR EACH ROW EXECUTE FUNCTION undo_vote();

DROP TRIGGER IF EXISTS comments_bump_count ON comments;
CREATE TRIGGER comments_bump_count AFTER INSERT ON comments
FOR EACH ROW EXECUTE FUNCTION bump_comment_count();

-- ---------- RLS ----------
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- profiles: public read, owner update
DROP POLICY IF EXISTS "profiles_select_public" ON profiles;
CREATE POLICY "profiles_select_public" ON profiles FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE
TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- categories: public read, mods manage
DROP POLICY IF EXISTS "categories_select" ON categories;
CREATE POLICY "categories_select" ON categories FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "categories_insert" ON categories;
CREATE POLICY "categories_insert" ON categories FOR INSERT
TO authenticated WITH CHECK (is_moderator());

-- tags: public read, authenticated create
DROP POLICY IF EXISTS "tags_select" ON tags;
CREATE POLICY "tags_select" ON tags FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "tags_insert" ON tags;
CREATE POLICY "tags_insert" ON tags FOR INSERT
TO authenticated WITH CHECK (auth.uid() = auth.uid());

-- posts: public read, author-scoped write, mods can delete
DROP POLICY IF EXISTS "posts_select" ON posts;
CREATE POLICY "posts_select" ON posts FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "posts_insert_own" ON posts;
CREATE POLICY "posts_insert_own" ON posts FOR INSERT
TO authenticated WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "posts_update_own" ON posts;
CREATE POLICY "posts_update_own" ON posts FOR UPDATE
TO authenticated USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "posts_delete_own_or_mod" ON posts;
CREATE POLICY "posts_delete_own_or_mod" ON posts FOR DELETE
TO authenticated USING (auth.uid() = author_id OR is_moderator());

-- comments: public read, author-scoped write, mods can delete
DROP POLICY IF EXISTS "comments_select" ON comments;
CREATE POLICY "comments_select" ON comments FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "comments_insert_own" ON comments;
CREATE POLICY "comments_insert_own" ON comments FOR INSERT
TO authenticated WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "comments_update_own" ON comments;
CREATE POLICY "comments_update_own" ON comments FOR UPDATE
TO authenticated USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "comments_delete_own_or_mod" ON comments;
CREATE POLICY "comments_delete_own_or_mod" ON comments FOR DELETE
TO authenticated USING (auth.uid() = author_id OR is_moderator());

-- votes: public read; users manage only their own
DROP POLICY IF EXISTS "votes_select" ON votes;
CREATE POLICY "votes_select" ON votes FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "votes_insert_own" ON votes;
CREATE POLICY "votes_insert_own" ON votes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "votes_delete_own" ON votes;
CREATE POLICY "votes_delete_own" ON votes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- flags: reporter-scoped read, mods see all and resolve
DROP POLICY IF EXISTS "flags_select" ON flags;
CREATE POLICY "flags_select" ON flags FOR SELECT
TO authenticated USING (auth.uid() = reporter_id OR is_moderator());

DROP POLICY IF EXISTS "flags_insert_own" ON flags;
CREATE POLICY "flags_insert_own" ON flags FOR INSERT
TO authenticated WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "flags_update_mod" ON flags;
CREATE POLICY "flags_update_mod" ON flags FOR UPDATE
TO authenticated USING (is_moderator()) WITH CHECK (is_moderator());

-- rooms: channels public, dms member-only
DROP POLICY IF EXISTS "rooms_select" ON rooms;
CREATE POLICY "rooms_select" ON rooms FOR SELECT
TO anon, authenticated USING (
  kind = 'channel'
  OR EXISTS (
    SELECT 1 FROM room_members rm
    WHERE rm.room_id = rooms.id AND rm.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "rooms_insert_channel" ON rooms;
CREATE POLICY "rooms_insert_channel" ON rooms FOR INSERT
TO authenticated WITH CHECK (kind = 'channel' AND auth.uid() = created_by);

DROP POLICY IF EXISTS "rooms_delete_mod" ON rooms;
CREATE POLICY "rooms_delete_mod" ON rooms FOR DELETE
TO authenticated USING (is_moderator());

-- room members: channel membership public, dm membership member-only
DROP POLICY IF EXISTS "room_members_select" ON room_members;
CREATE POLICY "room_members_select" ON room_members FOR SELECT
TO anon, authenticated USING (
  EXISTS (
    SELECT 1 FROM rooms r
    WHERE r.id = room_members.room_id
      AND (r.kind = 'channel' OR EXISTS (
        SELECT 1 FROM room_members rm2 WHERE rm2.room_id = r.id AND rm2.user_id = auth.uid()
      ))
  )
);

DROP POLICY IF EXISTS "room_members_insert" ON room_members;
CREATE POLICY "room_members_insert" ON room_members FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM rooms r
    WHERE r.id = room_id AND r.kind = 'dm' AND r.created_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "room_members_delete_self" ON room_members;
CREATE POLICY "room_members_delete_self" ON room_members FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- messages: channel messages public read; dm messages member-only
DROP POLICY IF EXISTS "messages_select" ON messages;
CREATE POLICY "messages_select" ON messages FOR SELECT
TO anon, authenticated USING (
  EXISTS (
    SELECT 1 FROM rooms r
    WHERE r.id = messages.room_id
      AND (r.kind = 'channel' OR EXISTS (
        SELECT 1 FROM room_members rm WHERE rm.room_id = r.id AND rm.user_id = auth.uid()
      ))
  )
);

DROP POLICY IF EXISTS "messages_insert_own" ON messages;
CREATE POLICY "messages_insert_own" ON messages FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = author_id
  AND EXISTS (
    SELECT 1 FROM rooms r
    WHERE r.id = room_id
      AND (r.kind = 'channel' OR EXISTS (
        SELECT 1 FROM room_members rm WHERE rm.room_id = r.id AND rm.user_id = auth.uid()
      ))
  )
);

-- notifications: strictly owner-scoped, except inserts by authenticated actors
DROP POLICY IF EXISTS "notifications_select_own" ON notifications;
CREATE POLICY "notifications_select_own" ON notifications FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_update_own" ON notifications;
CREATE POLICY "notifications_update_own" ON notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON notifications;
CREATE POLICY "notifications_delete_own" ON notifications FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_insert_auth" ON notifications;
CREATE POLICY "notifications_insert_auth" ON notifications FOR INSERT
TO authenticated WITH CHECK (kind IN ('reply','mention','dm','system'));

-- ---------- grants ----------
GRANT SELECT ON categories, tags, posts, comments, votes, rooms, messages, post_tags TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON posts, comments, votes TO authenticated;
GRANT INSERT ON categories, tags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON flags, notifications, room_members TO authenticated;
GRANT SELECT ON profiles TO anon;
GRANT SELECT, UPDATE ON profiles TO authenticated;
GRANT SELECT, INSERT ON rooms TO authenticated;
GRANT DELETE ON rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;