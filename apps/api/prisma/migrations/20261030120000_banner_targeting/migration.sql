-- Home-screen banners: a separate picture for phones and the app, a name
-- (alt text), a language list (empty = everyone) and an optional date window.
-- Existing banners keep showing to everyone, with no dates.
ALTER TABLE "banners" ADD COLUMN     "ends_at" TIMESTAMP(3),
ADD COLUMN     "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "mobile_image_url" TEXT,
ADD COLUMN     "starts_at" TIMESTAMP(3),
ADD COLUMN     "title" TEXT;
