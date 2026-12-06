export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  role: 'member' | 'mod' | 'admin';
  bio: string | null;
  created_at: string;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
};

export type Tag = {
  id: string;
  name: string;
  slug: string;
};

export type Post = {
  id: string;
  author_id: string;
  category_id: string;
  title: string;
  content: string;
  score: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  author?: Profile | null;
  category?: Category | null;
  tags?: Tag[];
};

export type Comment = {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  content: string;
  score: number;
  created_at: string;
  author?: Profile | null;
};

export type Room = {
  id: string;
  kind: 'channel' | 'dm';
  name: string | null;
  slug: string | null;
  description: string | null;
  created_by: string | null;
  created_at: string;
};

export type RoomMember = {
  id: string;
  room_id: string;
  user_id: string;
  joined_at: string;
  profile?: Profile | null;
};

export type Message = {
  id: string;
  room_id: string;
  author_id: string;
  body: string;
  created_at: string;
  author?: Profile | null;
};

export type Notification = {
  id: string;
  user_id: string;
  kind: 'reply' | 'mention' | 'dm' | 'system';
  payload: Record<string, unknown>;
  seen: boolean;
  created_at: string;
};

export type Flag = {
  id: string;
  reporter_id: string;
  post_id: string | null;
  comment_id: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
};

export type Vote = {
  id: string;
  user_id: string;
  post_id: string | null;
  comment_id: string | null;
  value: number;
  created_at: string;
};
