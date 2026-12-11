-- The kind of review a round is: the board keeps the same five sections (cards, summary and publishing are untouched),
-- only the titles and hints of the sections change with the format.
ALTER TABLE aar_rounds_all ADD COLUMN format TEXT COLLATE "C" NOT NULL DEFAULT 'debrief'
  CHECK (format IN ('debrief','working','interview'));
-- A view made with SELECT * keeps the columns it had; the new column is appended, so the view can be replaced.
CREATE OR REPLACE VIEW aar_rounds AS SELECT * FROM aar_rounds_all WHERE deleted_at IS NULL;
