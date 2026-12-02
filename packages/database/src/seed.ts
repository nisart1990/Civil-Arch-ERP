import * as crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { PERMISSION_ACTIONS, PERMISSION_MODULES, SYSTEM_ROLES } from '@erp/shared-types';

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export async function seedPlatform(prisma: PrismaClient) {
  // 1. Seed global permission catalog
  for (const mod of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      const key = `${mod.toLowerCase()}:*:${action.toLowerCase()}`;
      await prisma.permission.upsert({
        where: { key },
        update: {},
        create: { module: mod, resource: '*', action, key },
      });
    }
  }

  // 2. Seed default demo company
  const company = await prisma.company.upsert({
    where: { slug: 'apex-infra' },
    update: {},
    create: {
      name: 'Apex Infra & Design Ltd.',
      legalName: 'Apex Infrastructure & Architecture Private Limited',
      slug: 'apex-infra',
      gstin: '27AABCA1234E1Z5',
      pan: 'AABCA1234E',
      registeredAddress: '14th Floor, Maker Chambers, Nariman Point, Mumbai 400021',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
    },
  });

  // 3. Seed 21 configurable system roles for the company
  for (const roleDef of SYSTEM_ROLES) {
    await prisma.role.upsert({
      where: { companyId_code: { companyId: company.id, code: roleDef.code } },
      update: {
        name: roleDef.label,
        description: roleDef.description,
        isPrivileged: Boolean(roleDef.isPrivileged),
      },
      create: {
        companyId: company.id,
        code: roleDef.code,
        name: roleDef.label,
        description: roleDef.description,
        isSystem: true,
        isPrivileged: Boolean(roleDef.isPrivileged),
      },
    });
  }

  // 4. Seed default admin user: admin@apexinfra.in / Admin@1234
  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { companyId_code: { companyId: company.id, code: 'COMPANY_ADMIN' } },
  });

  const adminUser = await prisma.user.upsert({
    where: { companyId_email: { companyId: company.id, email: 'admin@apexinfra.in' } },
    update: {},
    create: {
      companyId: company.id,
      email: 'admin@apexinfra.in',
      fullName: 'Arjun Mehta',
      passwordHash: hashPassword('Admin@1234'),
      isActive: true,
    },
  });

  const existingRoleLink = await prisma.userRole.findFirst({
    where: { userId: adminUser.id, roleId: adminRole.id },
  });
  if (!existingRoleLink) {
    await prisma.userRole.create({
      data: { userId: adminUser.id, roleId: adminRole.id, scopeType: 'COMPANY' },
    });
  }

  // 5. Seed initial Branch, Client, and Project so workspace is immediately populated
  await prisma.companyBranch.upsert({
    where: { companyId_code: { companyId: company.id, code: 'HBL-HQ' } },
    update: {},
    create: {
      companyId: company.id,
      code: 'HBL-HQ',
      name: 'Hubli Head Office',
      stateCode: '29',
      isHeadOffice: true,
    },
  });

  const existingClient = await prisma.client.findFirst({ where: { companyId: company.id } });
  const client =
    existingClient ??
    (await prisma.client.create({
      data: {
        companyId: company.id,
        name: 'Skyline Developers Pvt Ltd',
        category: 'COMMERCIAL',
        gstin: '29AABCS9912K1Z2',
        email: 'projects@skylinedev.in',
        mobile: '+91 98450 11223',
        billingAddress: 'Vidyanagar, Hubli, Karnataka 580021',
      },
    }));

  await prisma.project.upsert({
    where: { companyId_code: { companyId: company.id, code: 'PRJ-26-0001' } },
    update: {},
    create: {
      companyId: company.id,
      clientId: client.id,
      code: 'PRJ-26-0001',
      name: 'Skyline Commercial Tower',
      type: 'COMMERCIAL',
      contractType: 'ITEM_RATE',
      status: 'ACTIVE',
      location: 'Hubli, Karnataka',
      budget: 64000000,
      contractValue: 75000000,
      progressPercent: 45,
    },
  });

  return company;
}
