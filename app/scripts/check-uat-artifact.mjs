// Fails when a deployable build still carries a demo page, route or way of signing in meant for development.
// Markers are strings that only the development code contains.
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? 'dist-uat/server/index.js';
const markers = [
  '/__demo', '/demo-sources', 'LOCAL_DEMO', 'LOCAL_OPEN_SIGNUP', 'DEMO_AAR', 'PRESENTATION', '/presentation/', 'เอกสารต้นฉบับตัวอย่าง', 'บัญชีทดลอง', 'ข้อมูลทดลอง', 'โหมดทดลอง', 'พื้นที่ทดลอง',
  'ผู้ดูแลทดลอง', 'demo-role', 'demo-control', 'demo-lead', 'demo-admin', 'demo-member', 'demo-colleague', 'example.com/baai',
  'oai-authenticated-user-id', 'signin-with-chatgpt', 'accounts.google.com', 'googleapis.com', 'GOOGLE_CLIENT_ID',
];
const source = readFileSync(file, 'utf8');
// The bundler writes Thai text as \uXXXX escapes, so the file is compared both ways.
const readable = source.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
const found = markers.filter((marker) => readable.includes(marker));
if (found.length) {
  console.error(`${file} still contains development-only code: ${found.join(', ')}`);
  process.exit(1);
}
console.log(`${file}: no development sign-in, demo route or demo page (${markers.length} markers checked)`);
