import 'dotenv/config';
import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL before running migrations. Copy .env.example to .env.');
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const migrationsUrl = new URL('../db/migrations/', import.meta.url);
  const files = (await readdir(migrationsUrl)).filter(file => file.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, migrationsUrl), 'utf8');
    await client.query(sql);
    console.log(`Applied ${file}`);
  }
} finally {
  await client.end();
}
