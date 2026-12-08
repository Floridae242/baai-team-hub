// Private files: stored in the database, read only through an item the viewer may open.
const fileLimit = 5 * 1024 * 1024;
const ownerQuota = 100 * 1024 * 1024;
const sweepAfter = 7 * 86400000;
const startsWith = (...expected: number[]) => (bytes: Uint8Array): boolean => expected.every((value, index) => bytes[index] === value);
const zip = startsWith(0x50, 0x4b, 0x03, 0x04);
const plainText = (bytes: Uint8Array): boolean => !bytes.includes(0);
// The extension picks the type and the first bytes must agree; the browser's content type is never trusted.
const fileTypes: Record<string, [mime: string, matches: (bytes: Uint8Array) => boolean]> = {
  pdf: ['application/pdf', startsWith(0x25, 0x50, 0x44, 0x46, 0x2d)],
  png: ['image/png', startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
  jpg: ['image/jpeg', startsWith(0xff, 0xd8, 0xff)],
  jpeg: ['image/jpeg', startsWith(0xff, 0xd8, 0xff)],
  webp: ['image/webp', (bytes: Uint8Array) => startsWith(0x52, 0x49, 0x46, 0x46)(bytes) && startsWith(0x57, 0x45, 0x42, 0x50)(bytes.subarray(8))],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', zip],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', zip],
  csv: ['text/csv', plainText],
  txt: ['text/plain', plainText],
};

async function fileBytes(request: Request): Promise<Uint8Array> {
  const tooLarge = () => fail(413, 'ไฟล์ใหญ่เกิน 5 MB');
  if (Number(request.headers.get('content-length')) > fileLimit) tooLarge();
  if (!request.body) fail(400, 'ไม่พบเนื้อไฟล์');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > fileLimit) {
      await reader.cancel();
      tooLarge();
    }
    chunks.push(value);
  }
  if (!size) fail(400, 'ไฟล์ว่างเปล่า');
  const bytes = new Uint8Array(size);
  chunks.reduce((offset, chunk) => (bytes.set(chunk, offset), offset + chunk.byteLength), 0);
  return bytes;
}

function fileName(request: Request): string {
  let raw!: string;
  try {
    raw = decodeURIComponent(request.headers.get('x-file-name') || '');
  } catch {
    fail(400, 'ชื่อไฟล์ไม่ถูกต้อง');
  }
  return textField(raw.replace(/[\u0000-\u001f\u007f/\\]/g, ' '), 'ชื่อไฟล์', 150);
}

// Items in the trash still hold their files, so these read the _all tables.
const unreferenced = `NOT EXISTS (SELECT 1 FROM attachments_all a WHERE a.team_id=files.team_id AND a.file_id=files.id)
  AND NOT EXISTS (SELECT 1 FROM portfolios p WHERE p.team_id=files.team_id AND (p.cover_file_id=files.id OR p.avatar_file_id=files.id))
  AND NOT EXISTS (SELECT 1 FROM portfolio_cards_all c WHERE c.team_id=files.team_id AND c.cover_file_id=files.id)`;

// The same upload key returns the first upload, so a retry never stores a second copy.
async function uploadFile(db: Transaction, user: Actor & { swept?: number }, now: string, request: Request): Promise<Row> {
  if (request.headers.get('content-type') !== 'application/octet-stream') fail(415, 'รูปแบบการอัปโหลดไม่รองรับ');
  const name = fileName(request);
  const key = textField(request.headers.get('x-upload-key'), 'รหัสการอัปโหลด', 64);
  const type = fileTypes[name.split('.').at(-1)!.toLowerCase()];
  if (!type) fail(415, 'รองรับเฉพาะ PDF, PNG, JPG, WEBP, DOCX, XLSX, PPTX, CSV และ TXT');
  const bytes = await fileBytes(request);
  if (!type[1](bytes)) fail(415, 'เนื้อไฟล์ไม่ตรงกับนามสกุล');
  const existing = () => first(db, 'SELECT id,name,mime,size FROM files WHERE team_id=? AND owner_id=? AND upload_key=?',
    user.team_id, user.id, key);
  await requireActor(db, user);
  const swept = await db.prepare(`DELETE FROM files WHERE team_id=? AND owner_id=? AND created_at<? AND ${unreferenced}`)
    .bind(user.team_id, user.id, new Date(Date.parse(now) - sweepAfter).toISOString()).run();
  user.swept = swept.meta.changes;
  const saved = await existing();
  if (saved) return saved;
  await db.prepare(`INSERT INTO files(id,team_id,owner_id,upload_key,name,mime,size,content,created_at)
    SELECT ?,?,?,?,?,?,?,?,? WHERE ${actorAllowed()}
      AND (SELECT COALESCE(SUM(size),0) FROM files WHERE team_id=? AND owner_id=?)+?<=?
    ON CONFLICT(team_id,owner_id,upload_key) DO NOTHING`)
    .bind(crypto.randomUUID(), user.team_id, user.id, key, name, type[0], bytes.byteLength, bytes, now,
      ...actorBindings(user), user.team_id, user.id, bytes.byteLength, ownerQuota).run();
  const stored = await existing();
  if (!stored) fail(413, 'พื้นที่ไฟล์ของคุณเต็ม (100 MB) นำไฟล์ที่ไม่ใช้ออกแล้วลองอีกครั้งภายหลัง');
  return stored;
}

async function fileReadable(db: Transaction, user: Actor, file: Row): Promise<boolean> {
  const targets = await all(db, `
    SELECT target_kind AS kind,target_id AS id FROM attachments WHERE team_id=? AND file_id=?
    UNION SELECT 'card',id FROM portfolio_cards WHERE team_id=? AND cover_file_id=?
    UNION SELECT 'portfolio',user_id FROM portfolios WHERE team_id=? AND (avatar_file_id=? OR (cover_file_id=? AND (cover_mode='image' OR user_id=?)))`,
  user.team_id, file.id, user.team_id, file.id, user.team_id, file.id, file.id, user.id);
  if (!targets.length) return file.owner_id === user.id;
  for (const target of targets) {
    if (await mayRead(db, user, target.kind, target.id)) return true;
  }
  return false;
}

async function serveFile(db: Transaction, user: Actor, id: string): Promise<Response> {
  await requireActor(db, user);
  const file = await first(db, 'SELECT id,owner_id,name,mime FROM files WHERE team_id=? AND id=?', user.team_id, id);
  if (!file || !await fileReadable(db, user, file)) notFound();
  const { content } = (await first(db, 'SELECT content FROM files WHERE team_id=? AND id=?', user.team_id, id))!;
  const inline = file.mime.startsWith('image/') || file.mime === 'application/pdf';
  // Chrome's PDF viewer will not run under the page policy, so a PDF only forbids framing.
  const policy = file.mime === 'application/pdf' ? "frame-ancestors 'none'" : "default-src 'none'; frame-ancestors 'none'";
  return new Response(content, { headers: {
    'Cache-Control': 'private, no-store',
    'Content-Type': file.mime,
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`,
    'Content-Security-Policy': policy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  } });
}
