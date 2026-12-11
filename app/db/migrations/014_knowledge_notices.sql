-- In-app notices to a post's author when a reader marks it applied or asks for a correction.
-- The notice carries no reader name in the page (flag reasons are anonymous by design).
ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('mention','reply','assigned','due','topic','help','applied','flag'));
ALTER TABLE notifications DROP CONSTRAINT notifications_topic_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_topic_kind_check
  CHECK (topic_kind IN ('site','ndp','skill','help','knowledge'));
