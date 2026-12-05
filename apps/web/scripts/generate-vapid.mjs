import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';

const directory = path.dirname(fileURLToPath(import.meta.url));
const target = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(directory, '../.env.local');
let contents = '';
try { contents = fs.readFileSync(target, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
if (/^\s*(?:NEXT_PUBLIC_VAPID_PUBLIC_KEY|VAPID_PRIVATE_KEY)\s*=/m.test(contents)) {
  process.stderr.write('VAPID values already exist; no file changed.\n');
  process.exitCode = 1;
} else {
  const keys = webpush.generateVAPIDKeys();
  const addition = `${contents && !contents.endsWith('\n') ? '\n' : ''}NEXT_PUBLIC_VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`;
  fs.appendFileSync(target, addition, { mode: 0o600 });
  process.stdout.write('VAPID keys saved locally. Set VAPID_SUBJECT separately.\n');
}
