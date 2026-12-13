// Presigned read URLs for camera images.
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { IMAGES_BUCKET } from '../lib/images.mjs';

const URL_EXPIRES_SECONDS = 900; // 15 min

// Created once per Lambda instance, reused across invocations.
const s3 = new S3Client();

// Signed locally with the function's credentials: no call to S3.
// Anyone with the URL can read this one image until it expires.
export function imageUrl(objectKey) {
  const command = new GetObjectCommand({ Bucket: IMAGES_BUCKET, Key: objectKey });
  return getSignedUrl(s3, command, { expiresIn: URL_EXPIRES_SECONDS });
}
