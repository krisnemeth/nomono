// Sets the bucket's CORS rule, then proves what the app relies on: signed part uploads, ListParts, and range reads.
// node scripts/storage-check.mjs [https://your-site]
import { config } from "dotenv";
import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectCommand, GetBucketCorsCommand,
  GetObjectCommand, ListPartsCommand, PutBucketCorsCommand, S3Client, UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

config({ path: ".env.local", quiet: true });
const env = process.env, Bucket = env.STORAGE_BUCKET, Key = "check/parts.bin";
const s3 = new S3Client({
  endpoint: env.STORAGE_ENDPOINT, region: env.STORAGE_REGION, forcePathStyle: true, requestChecksumCalculation: "WHEN_REQUIRED",
  credentials: { accessKeyId: env.STORAGE_KEY_ID, secretAccessKey: env.STORAGE_SECRET },
});

await s3.send(new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [{
  AllowedOrigins: ["*"], AllowedMethods: ["GET", "PUT", "HEAD"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag", "Content-Range", "Content-Length"], MaxAgeSeconds: 3600,
}] } }));
console.log("cors", JSON.stringify((await s3.send(new GetBucketCorsCommand({ Bucket }))).CORSRules));

const { UploadId } = await s3.send(new CreateMultipartUploadCommand({ Bucket, Key, ContentType: "audio/mp4" }));
try {
  const origin = process.argv[2] ?? "http://localhost:3005", sizes = [8 * 1024 * 1024, 1000];
  for (const [i, size] of sizes.entries()) {
    const url = await getSignedUrl(s3, new UploadPartCommand({ Bucket, Key, UploadId, PartNumber: i + 1 }), { expiresIn: 600 });
    const pre = await fetch(url, { method: "OPTIONS", headers: { origin, "access-control-request-method": "PUT" } });
    const put = await fetch(url, { method: "PUT", body: new Uint8Array(size).fill(i + 1), headers: { origin } });
    console.log("part", i + 1, "preflight", pre.status, pre.headers.get("access-control-allow-origin"), "put", put.status, put.headers.get("etag"), put.ok ? "" : await put.text());
  }
  const { Parts } = await s3.send(new ListPartsCommand({ Bucket, Key, UploadId }));
  console.log("listed", Parts?.map((p) => [p.PartNumber, p.Size]));
  await s3.send(new CompleteMultipartUploadCommand({ Bucket, Key, UploadId, MultipartUpload: { Parts: Parts.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })) } }));
  const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket, Key }), { expiresIn: 6 * 24 * 3600 });
  const res = await fetch(url, { headers: { origin, range: "bytes=8388600-8388615" } });
  console.log("range", res.status, res.headers.get("content-range"), res.headers.get("content-type"), res.headers.get("access-control-allow-origin"), [...new Uint8Array(await res.arrayBuffer())].join(""));
  await s3.send(new DeleteObjectCommand({ Bucket, Key }));
  console.log("ok");
} catch (e) {
  await s3.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId })).catch(() => {});
  throw e;
}
