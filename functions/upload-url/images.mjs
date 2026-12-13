// Creates a presigned POST: a one-time permission
// to upload one image straight to S3, without AWS credentials.
import { randomUUID } from 'node:crypto';
import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { IMAGES_BUCKET, MAX_IMAGE_BYTES, IMAGE_TYPES, imageFolder } from '../lib/images.mjs';

const EXPIRES_SECONDS = 300; // 5 min to start the upload

// Created once per Lambda instance, reused across requests.
const s3 = new S3Client();

// The policy is signed with the function's credentials.
// S3 checks it on upload and rejects anything else:
// another key, another content type, an empty file or over 1 MB.
export async function createUpload(sensorId, contentType) {
  const objectKey = `${imageFolder(sensorId)}${randomUUID()}.${IMAGE_TYPES[contentType]}`;

  const { url, fields } = await createPresignedPost(s3, {
    Bucket: IMAGES_BUCKET,
    Key: objectKey,
    Fields: { 'Content-Type': contentType },
    Conditions: [
      ['content-length-range', 1, MAX_IMAGE_BYTES],
      ['eq', '$Content-Type', contentType],
    ],
    Expires: EXPIRES_SECONDS,
  });

  return { url, fields, object_key: objectKey, expires_in: EXPIRES_SECONDS };
}
