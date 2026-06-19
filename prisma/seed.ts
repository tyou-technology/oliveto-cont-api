import { PrismaClient } from '@prisma/client';
import { seedCalculatorReference } from './seeds/calculator-reference.seed';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  await seedCalculatorReference(prisma);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
