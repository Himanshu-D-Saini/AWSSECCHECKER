const { CloudFrontClient, GetDistributionCommand } = require('@aws-sdk/client-cloudfront');

const client = new CloudFrontClient({ region: process.env.AWS_REGION || 'us-east-1' });

async function scanCloudFront() {
  const distributionId = process.env.TARGET_DISTRIBUTION_ID;
  if (!distributionId) {
    return {
      distributionId: null,
      enabled: false,
      originPublic: false,
      defaultRootObject: null,
      viewerProtocolPolicy: null,
      httpVersion: null
    };
  }

  try {
    const response = await client.send(new GetDistributionCommand({ Id: distributionId }));
    const config = response.Distribution && response.Distribution.DistributionConfig;
    const origins = config && config.Origins && config.Origins.Items;
    const origin = Array.isArray(origins) && origins.length > 0 ? origins[0] : null;
    const s3Origin = origin && origin.S3OriginConfig;
    const originPublic = !!(s3Origin && (!s3Origin.OriginAccessIdentity || s3Origin.OriginAccessIdentity === ''));

    return {
      distributionId,
      enabled: config.Enabled,
      originPublic,
      defaultRootObject: config.DefaultRootObject || null,
      viewerProtocolPolicy: config.DefaultCacheBehavior && config.DefaultCacheBehavior.ViewerProtocolPolicy,
      httpVersion: config.HttpVersion || null
    };
  } catch (error) {
    console.warn('CloudFront scan failed:', error.message);
    return {
      distributionId,
      enabled: false,
      originPublic: false,
      defaultRootObject: null,
      viewerProtocolPolicy: null,
      httpVersion: null
    };
  }
}

module.exports = { scanCloudFront };
