// Creates the first OWNER account in an empty production database.
//
// Production never runs the demo seed (it creates Test1234 accounts), so this
// is how the very first login comes to exist. It is idempotent: when an owner
// already exists it changes nothing, so it is safe to run on every deploy.
//
// Plain JavaScript on purpose: it runs inside the API runtime image, which has
// @prisma/client and bcrypt but should not need ts-node.
//
// Usage (inside the api container):
//   OWNER_EMAIL=owner@example.com OWNER_PASSWORD='…' node prisma/create-owner.js
'use strict';

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const BCRYPT_ROUNDS = 12; // same as auth.service
const MIN_PASSWORD_LENGTH = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function main() {
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findFirst({ where: { role: 'OWNER' }, select: { email: true } });
    if (existing) {
      console.log(`create-owner: an owner already exists (${existing.email}); nothing to do`);
      return;
    }

    const email = (process.env.OWNER_EMAIL || '').trim().toLowerCase(); // login lowercases too
    const password = process.env.OWNER_PASSWORD || '';
    if (!EMAIL.test(email)) throw new Error('OWNER_EMAIL is missing or not an email address');
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`OWNER_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    if (await prisma.user.findUnique({ where: { email } })) {
      throw new Error(`${email} is already registered with another role; pick another OWNER_EMAIL`);
    }

    await prisma.user.create({
      data: {
        email,
        password: await bcrypt.hash(password, BCRYPT_ROUNDS),
        role: 'OWNER',
        fullName: process.env.OWNER_NAME || 'Owner',
      },
    });
    console.log(`create-owner: owner ${email} created`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(`create-owner: ${err.message}`);
  process.exit(1);
});
