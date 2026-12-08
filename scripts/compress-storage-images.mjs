/**
 * Jednorazowa kompresja zdjęć już w Storage + aktualizacja URL w DB.
 *
 * Użycie (z katalogu syrenah-store):
 *   node --env-file=.env scripts/compress-storage-images.mjs
 *   node --env-file=.env scripts/compress-storage-images.mjs --dry-run
 *   node --env-file=.env scripts/compress-storage-images.mjs --force
 *
 * --dry-run  tylko raport, bez uploadu
 * --force    kompresuj też pliki < 350 KB
 */
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";

const BUCKET = "product-images";
const MAX_WIDTH = 1920;
const WEBP_QUALITY = 80;
const SKIP_BELOW = 350 * 1024;

const dryRun = process.argv.includes("--dry-run");
const force = process.argv.includes("--force");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error(
    "Brak NEXT_PUBLIC_SUPABASE_URL lub SUPABASE_SERVICE_ROLE_KEY w .env"
  );
  process.exit(1);
}

const prisma = new PrismaClient();
const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function parseStoragePath(url) {
  try {
    const u = new URL(url);
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const idx = u.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(u.pathname.slice(idx + marker.length));
  } catch {
    return null;
  }
}

function isVideoPath(path) {
  return /\.(mp4|webm|mov)$/i.test(path);
}

async function optimize(buffer) {
  return sharp(buffer)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}

async function collectTargets() {
  const targets = [];

  const productImages = await prisma.image.findMany({
    select: { id: true, url: true },
  });
  for (const row of productImages) {
    targets.push({ table: "images", id: row.id, url: row.url });
  }

  const heroImages = await prisma.heroImage.findMany({
    select: { id: true, imageUrl: true, mediaType: true },
  });
  for (const row of heroImages) {
    if (row.mediaType === "video") continue;
    targets.push({ table: "hero_images", id: row.id, url: row.imageUrl });
  }

  const ig = await prisma.instagramPhoto.findMany({
    select: { id: true, imageUrl: true },
  });
  for (const row of ig) {
    targets.push({ table: "instagram_photos", id: row.id, url: row.imageUrl });
  }

  return targets;
}

async function updateUrl(table, id, url) {
  if (table === "images") {
    await prisma.image.update({ where: { id }, data: { url } });
  } else if (table === "hero_images") {
    await prisma.heroImage.update({
      where: { id },
      data: { imageUrl: url },
    });
  } else if (table === "instagram_photos") {
    await prisma.instagramPhoto.update({
      where: { id },
      data: { imageUrl: url },
    });
  }
}

async function processOne(target) {
  const path = parseStoragePath(target.url);
  if (!path) {
    return { status: "skip", reason: "nie-supabase-storage" };
  }
  if (isVideoPath(path)) {
    return { status: "skip", reason: "video" };
  }

  const { data: blob, error: dlError } = await supabase.storage
    .from(BUCKET)
    .download(path);

  if (dlError || !blob) {
    return {
      status: "error",
      reason: dlError?.message || "download failed",
    };
  }

  const input = Buffer.from(await blob.arrayBuffer());
  const before = input.length;

  if (!force && before < SKIP_BELOW) {
    return { status: "skip", reason: `już małe (${formatBytes(before)})`, before };
  }

  const optimized = await optimize(input);
  const after = optimized.length;

  if (after >= before * 0.95) {
    return {
      status: "skip",
      reason: `kompresja prawie nic nie daje (${formatBytes(before)} → ${formatBytes(after)})`,
      before,
      after,
    };
  }

  if (dryRun) {
    return { status: "would-compress", before, after };
  }

  const newPath = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.webp`;
  const { error: upError } = await supabase.storage.from(BUCKET).upload(newPath, optimized, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });

  if (upError) {
    return { status: "error", reason: upError.message, before };
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(BUCKET).getPublicUrl(newPath);

  await updateUrl(target.table, target.id, publicUrl);

  const { error: delError } = await supabase.storage.from(BUCKET).remove([path]);
  if (delError) {
    console.warn(`  ! nie usunięto starego pliku ${path}: ${delError.message}`);
  }

  return { status: "compressed", before, after, newPath };
}

async function main() {
  console.log(
    `Kompresja Storage${dryRun ? " [DRY-RUN]" : ""}${force ? " [FORCE]" : ""}`
  );

  const targets = await collectTargets();
  console.log(`Znaleziono ${targets.length} rekordów z URL.`);

  const summary = {
    compressed: 0,
    skipped: 0,
    errors: 0,
    saved: 0,
  };

  for (const target of targets) {
    const label = `${target.table}/${target.id}`;
    process.stdout.write(`• ${label} … `);
    try {
      const result = await processOne(target);
      if (result.status === "compressed" || result.status === "would-compress") {
        summary.compressed += 1;
        summary.saved += (result.before || 0) - (result.after || 0);
        console.log(
          `${result.status} ${formatBytes(result.before)} → ${formatBytes(result.after)}`
        );
      } else if (result.status === "skip") {
        summary.skipped += 1;
        console.log(`skip (${result.reason})`);
      } else {
        summary.errors += 1;
        console.log(`ERROR: ${result.reason}`);
      }
    } catch (err) {
      summary.errors += 1;
      console.log(`ERROR: ${err?.message || err}`);
    }
  }

  console.log("\nGotowe.");
  console.log(
    `Skompresowane/plan: ${summary.compressed}, pominięte: ${summary.skipped}, błędy: ${summary.errors}`
  );
  console.log(`Szacunkowo zaoszczędzono: ${formatBytes(Math.max(0, summary.saved))}`);
  if (dryRun) {
    console.log("To był dry-run — nic nie zapisano. Odpal bez --dry-run, żeby wykonać.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
