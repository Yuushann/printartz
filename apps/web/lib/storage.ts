// Minimal Supabase Storage client (REST, service-role key — server only).
// Full-resolution artwork lives in a PRIVATE bucket; the browser only ever gets a
// reduced preview. Paid downloads are rendered server-side from these originals.

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET_FINALS || "printartz-finals";

function cfg() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase Storage is not configured (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  return { url: url.replace(/\/$/, ""), key };
}
const headers = (key: string, extra: Record<string, string> = {}) => ({
  Authorization: `Bearer ${key}`,
  apikey: key,
  ...extra,
});

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const { url, key } = cfg();
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: headers(key, { "Content-Type": "application/json" }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
  });
  // 200 = created; 400/409 "already exists" is fine.
  if (!res.ok) {
    const t = await res.text();
    if (!/already exists|Duplicate/i.test(t)) throw new Error(`Storage bucket error: ${t}`);
  }
  bucketReady = true;
}

export async function uploadFinal(storageKey: string, bytes: Uint8Array | Buffer): Promise<void> {
  const { url, key } = cfg();
  await ensureBucket();
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${storageKey}`, {
    method: "POST",
    headers: headers(key, { "Content-Type": "image/png", "x-upsert": "true" }),
    body: new Uint8Array(bytes),
  });
  if (!res.ok) throw new Error(`Storage upload failed: ${await res.text()}`);
}

export async function downloadFinal(storageKey: string): Promise<Buffer> {
  const { url, key } = cfg();
  const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${storageKey}`, { headers: headers(key) });
  if (!res.ok) throw new Error(`Storage download failed (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}
