// Looks up a camera image in S3.
import { S3Client, HeadObjectCommand } from '@aws-sdk/client-s3';
import { IMAGES_BUCKET } from '../lib/images.mjs';

// Created once per Lambda instance, reused across invocations.
const s3 = new S3Client();

// The stored image's size in bytes.
// Throws when there is no such image: the message is retried,
// and after 3 failures goes to the dead-letter queue.
export async function imageSize(objectKey) {
  try {
    const { ContentLength } = await s3.send(new HeadObjectCommand({ Bucket: IMAGES_BUCKET, Key: objectKey }));
    return ContentLength;
  } catch (err) {
    if (isMissing(err)) throw new Error(`image not found: ${objectKey}`);
    throw err;
  }
}

// Without s3:ListBucket, S3 answers 403 instead of 404
// for a missing key: it does not reveal which keys exist.
function isMissing(err) {
  const status = err.$metadata?.httpStatusCode;
  return status === 404 || status === 403;
}
