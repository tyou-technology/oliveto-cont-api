import { PrismaClient } from '@prisma/client';
import { SelicRepository } from '../../src/modules/calculator/repository/selic.repository';
import { SelicService } from '../../src/modules/calculator/service/selic.service';
import { BcbSelicClient } from '../../src/modules/calculator/resource/client/bcb-selic.client';

function hojeBR(): string {
  const d = new Date();
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${d.getFullYear()}`;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const start = process.env.SELIC_BACKFILL_START ?? '01/01/2021';
  const repository = new SelicRepository(prisma as never);
  const service = new SelicService(repository, new BcbSelicClient());
  const count = await service.sincronizarSelic(start, hojeBR());
  console.log(`SELIC backfill: ${count} months upserted (${start} -> ${hojeBR()})`);
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
