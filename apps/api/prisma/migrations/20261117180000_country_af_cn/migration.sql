-- Sign-up (and storefront) countries beyond RU/BY/TR.
ALTER TYPE "Country" ADD VALUE IF NOT EXISTS 'AF';
ALTER TYPE "Country" ADD VALUE IF NOT EXISTS 'CN';
