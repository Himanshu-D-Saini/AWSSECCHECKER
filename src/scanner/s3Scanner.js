const { S3Client, GetBucketAclCommand, GetBucketEncryptionCommand, GetPublicAccessBlockCommand, ListBucketsCommand } = require('@aws-sdk/client-s3');

const client = new S3Client({ region: process.env.AWS_REGION || 'us-east-1' });

async function scanS3() {
  const targetBucket = process.env.TARGET_BUCKET_NAME;
  let bucketName = targetBucket;

  if (!bucketName) {
    const buckets = await client.send(new ListBucketsCommand({}));
    bucketName = buckets.Buckets && buckets.Buckets.length > 0 ? buckets.Buckets[0].Name : null;
  }

  if (!bucketName) {
    return {
      bucketName: null,
      public: false,
      encrypted: false,
      publicAccessBlock: null
    };
  }

  const result = {
    bucketName,
    public: false,
    encrypted: true,
    publicAccessBlock: null
  };

  try {
    const publicAccess = await client.send(new GetPublicAccessBlockCommand({ Bucket: bucketName }));
    result.publicAccessBlock = publicAccess.PublicAccessBlockConfiguration;

    if (result.publicAccessBlock) {
      const config = result.publicAccessBlock;
      if (!config.BlockPublicAcls || !config.BlockPublicPolicy || !config.IgnorePublicAcls || !config.RestrictPublicBuckets) {
        result.public = true;
      }
    } else {
      result.public = true;
    }
  } catch (error) {
    if (error.name !== 'NoSuchPublicAccessBlockConfiguration') {
      console.warn('S3 public access block check failed:', error.message);
    } else {
      result.public = true;
    }
  }

  try {
    const acl = await client.send(new GetBucketAclCommand({ Bucket: bucketName }));
    const publicGrant = (acl.Grants || []).some(grant => {
      const uri = grant.Grantee && grant.Grantee.URI;
      return uri && (uri.includes('AllUsers') || uri.includes('AuthenticatedUsers'));
    });

    if (publicGrant) {
      result.public = true;
    }
  } catch (error) {
    console.warn('S3 ACL check failed:', error.message);
  }

  try {
    await client.send(new GetBucketEncryptionCommand({ Bucket: bucketName }));
    result.encrypted = true;
  } catch (error) {
    if (error.name === 'ServerSideEncryptionConfigurationNotFoundError' || error.name === 'NoSuchServerSideEncryptionConfiguration') {
      result.encrypted = false;
    } else {
      console.warn('S3 encryption check failed:', error.message);
    }
  }

  return result;
}

module.exports = { scanS3 };
