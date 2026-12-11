-- Portfolio Studio: Pixel Art covers, card frames, dividers, avatar rings and free stickers (docs/portfolio-studio.md).
-- Every column is optional, so portfolios saved before this migration open and save as before.
ALTER TABLE portfolios DROP CONSTRAINT portfolios_cover_mode_check;
ALTER TABLE portfolios ADD CONSTRAINT portfolios_cover_mode_check CHECK (cover_mode IN ('scene','image','art'));
ALTER TABLE portfolios ADD COLUMN cover_art TEXT COLLATE "C" CHECK (cover_art IN ('honey','midnight','mountain','datalab'));
ALTER TABLE portfolios ADD COLUMN focus_x INTEGER CHECK (focus_x BETWEEN 0 AND 100);
ALTER TABLE portfolios ADD COLUMN focus_y INTEGER CHECK (focus_y BETWEEN 0 AND 100);
ALTER TABLE portfolios ADD COLUMN card_frame TEXT COLLATE "C" CHECK (card_frame IN ('honey','midnight','mountain','datalab'));
ALTER TABLE portfolios ADD COLUMN divider TEXT COLLATE "C" CHECK (divider IN ('honey','midnight','mountain','datalab'));
ALTER TABLE portfolios ADD COLUMN avatar_ring TEXT COLLATE "C"
  CHECK (avatar_ring IN ('honey','midnight','mountain','datalab','honey-deco','midnight-deco','mountain-deco','datalab-deco'));
-- A JSON list of up to 8 stickers: [{"id","art","x","y","size","z"}]. x, y and size are percentages of the cover.
ALTER TABLE portfolios ADD COLUMN stickers TEXT COLLATE "C" NOT NULL DEFAULT '[]';
