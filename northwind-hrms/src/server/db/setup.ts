import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { applySchema, getDb } from './client';
import { seedDatabase } from './seed';
import { buildPolicyIndexFromPdf } from '../ai/policyIndex';

function ensureEnvFile(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  const examplePath = path.resolve(process.cwd(), '.env.example');

  if (fs.existsSync(envPath)) {
    return;
  }

  let content = fs.existsSync(examplePath)
    ? fs.readFileSync(examplePath, 'utf-8')
    : 'SESSION_SECRET=\nAI_API_KEY=\nAI_BASE_URL=https://api.openai.com/v1\nAI_MODEL=gpt-4o-mini\n';

  const secret = crypto.randomBytes(32).toString('hex');
  content = content.replace(
    /^SESSION_SECRET=.*$/m,
    `SESSION_SECRET=${secret}`,
  );
  fs.writeFileSync(envPath, content, 'utf-8');
  console.log('Created .env with generated SESSION_SECRET.');
}

async function main() {
  ensureEnvFile();
  const db = getDb();
  applySchema(db);
  console.log('Applied schema.sql to SQLite database.');
  seedDatabase(db);
  db.close();

  const attachDir = path.resolve(process.cwd(), 'attachments');
  if (fs.existsSync(attachDir)) {
    const policyFile = fs
      .readdirSync(attachDir)
      .find((f) => f.toLowerCase().endsWith('.pdf') && f.toLowerCase().includes('policy'));
    if (policyFile) {
      const sections = await buildPolicyIndexFromPdf(path.join(attachDir, policyFile));
      console.log(`Indexed ${sections.length} policy sections from ${policyFile}.`);
    }
  }
}

main().catch((err) => {
  console.error('Setup failed:', err);
  process.exit(1);
});
