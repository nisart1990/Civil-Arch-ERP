import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { prisma, forTenant } from '@erp/database';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly raw = prisma;

  forTenant(companyId: string) {
    return forTenant(prisma, companyId);
  }

  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
