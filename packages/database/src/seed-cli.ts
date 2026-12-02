import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { seedPlatform } from './seed';

for (const envPath of [path.resolve(process.cwd(), '.env'), path.resolve(process.cwd(), '../../.env')]) {
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const company = await seedPlatform(prisma);
    console.log(`Seeded company "${company.slug}" (${company.id}) and admin@apexinfra.in / Admin@1234`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
