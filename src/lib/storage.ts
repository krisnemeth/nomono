import "server-only";
import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectCommand, GetObjectCommand,
  ListPartsCommand, S3Client, UploadPartCommand, type Part,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/** Audio goes straight between the browser and Neon Object Storage. This server only signs the links. */
const s3 = new S3Client({
  endpoint: process.env.STORAGE_ENDPOINT, region: process.env.STORAGE_REGION, forcePathStyle: true, requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: { accessKeyId: process.env.STORAGE_KEY_ID!, secretAccessKey: process.env.STORAGE_SECRET! },
});
const Bucket = process.env.STORAGE_BUCKET!;

export const STORAGE_LIMIT = Number(process.env.STORAGE_LIMIT_GB || 5) * 1024 ** 3;

export const startUpload = async (Key: string, ContentType: string) =>
  (await s3.send(new CreateMultipartUploadCommand({ Bucket, Key, ContentType }))).UploadId!;

export const signPart = (Key: string, UploadId: string, PartNumber: number) =>
  getSignedUrl(s3, new UploadPartCommand({ Bucket, Key, UploadId, PartNumber }), { expiresIn: 6 * 3600 });

/** Joins the parts. False when some are missing. */
export async function finishUpload(Key: string, UploadId: string, size: number) {
  const parts: Part[] = [];
  for (let marker: string | undefined; ;) {
    const page = await s3.send(new ListPartsCommand({ Bucket, Key, UploadId, PartNumberMarker: marker }));
    parts.push(...(page.Parts ?? []));
    if (!page.IsTruncated) break;
    marker = page.NextPartNumberMarker;
  }
  if (parts.reduce((n, p) => n + (p.Size ?? 0), 0) !== size) return false;
  await s3.send(new CompleteMultipartUploadCommand({
    Bucket, Key, UploadId, MultipartUpload: { Parts: parts.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })) },
  }));
  return true;
}

export const signRead = (Key: string) => getSignedUrl(s3, new GetObjectCommand({ Bucket, Key }), { expiresIn: 24 * 3600 });

export const removeFile = (Key: string, UploadId: string | null) => UploadId
  ? s3.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId })).catch((e) => { if (e?.name !== "NoSuchUpload") throw e; })
  : s3.send(new DeleteObjectCommand({ Bucket, Key }));

/** Runs `work` over `items`, a few at a time. */
export async function pooled<T, R>(items: T[], work: (item: T, i: number) => Promise<R>, width = 8): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await work(items[i], i);
  }));
  return out;
}
