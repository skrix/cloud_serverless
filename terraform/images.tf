# Camera images. Uploaded straight from the camera with
# a presigned POST; the queue and the database get only the key.

resource "aws_s3_bucket" "images" {
  # Bucket names are global across AWS: Terraform adds a suffix.
  bucket_prefix = "${var.project}-images-"

  # Lab setup: destroy deletes the bucket with its images.
  force_destroy = true
}

# Private: images are read only through presigned URLs.
resource "aws_s3_bucket_public_access_block" "images" {
  bucket = aws_s3_bucket.images.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Images are kept a week, so storage does not keep growing.
resource "aws_s3_bucket_lifecycle_configuration" "images" {
  bucket = aws_s3_bucket.images.id

  rule {
    id     = "expire-images"
    status = "Enabled"

    filter {}

    expiration {
      days = 7
    }
  }
}

locals {
  # For the functions that use the bucket.
  images_env = { IMAGES_BUCKET = aws_s3_bucket.images.bucket }

  # Camera images only: camera/<sensor_id>/<uuid>.<ext>
  camera_images_arn = "${aws_s3_bucket.images.arn}/camera/*"

  # Read camera images: HeadObject, GetObject,
  # and signing read URLs (they carry the signer's permissions).
  camera_images_read_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "s3:GetObject"
      Resource = local.camera_images_arn
    }]
  })
}
