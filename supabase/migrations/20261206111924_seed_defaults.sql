/*
# Seed default categories and chat channels

1. Data
- Categories: general, announcements, help, showcases, off-topic.
- Channels: general, introductions, help (public chat channels).
- Starter tags for common topics.

2. Notes
- Rows use fixed uuids so re-running is idempotent (ON CONFLICT DO NOTHING).
- Channel rooms are created with a deterministic slug.
*/

INSERT INTO categories (id, name, slug, description) VALUES
  ('11111111-1111-1111-1111-111111111111', 'General', 'general', 'Community-wide discussion'),
  ('22222222-2222-2222-2222-222222222222', 'Announcements', 'announcements', 'News and updates from the team'),
  ('33333333-3333-3333-3333-333333333333', 'Help & Support', 'help-support', 'Ask questions, get unstuck'),
  ('44444444-4444-4444-4444-444444444444', 'Showcase', 'showcase', 'Show off what you built'),
  ('55555555-5555-5555-5555-555555555555', 'Off Topic', 'off-topic', 'Everything else')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO tags (name, slug) VALUES
  ('discussion', 'discussion'),
  ('question', 'question'),
  ('beginner', 'beginner'),
  ('advanced', 'advanced'),
  ('feedback', 'feedback'),
  ('news', 'news')
ON CONFLICT (name) DO NOTHING;

INSERT INTO rooms (id, kind, name, slug, description) VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'channel', 'general', 'general', 'Open chat for everyone'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'channel', 'introductions', 'introductions', 'Say hi and meet the community'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'channel', 'help', 'help', 'Quick help, live')
ON CONFLICT (slug) DO NOTHING;
