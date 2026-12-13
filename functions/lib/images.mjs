// Camera images in S3: the bucket, where a sensor's images go,
// and the limits of an upload.

export const IMAGES_BUCKET = process.env.IMAGES_BUCKET;

export const MAX_IMAGE_BYTES = 1024 * 1024; // 1 MB

// Content type -> file extension.
export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png' };

// A sensor may only upload into, and refer to, its own folder.
export function imageFolder(sensorId) {
  return `camera/${sensorId}/`;
}
