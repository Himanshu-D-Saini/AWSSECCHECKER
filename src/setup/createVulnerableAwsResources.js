const fs = require('fs');
const path = require('path');
const { finished } = require('stream/promises');
const archiver = require('archiver');
const { S3Client, CreateBucketCommand, PutBucketPolicyCommand, PutBucketAclCommand } = require('@aws-sdk/client-s3');
const { IAMClient, CreateRoleCommand, AttachRolePolicyCommand } = require('@aws-sdk/client-iam');
const { LambdaClient, CreateFunctionCommand } = require('@aws-sdk/client-lambda');
const { CloudFrontClient, CreateDistributionCommand } = require('@aws-sdk/client-cloudfront');
const { CloudTrailClient, CreateTrailCommand, StartLoggingCommand } = require('@aws-sdk/client-cloudtrail');

const region = process.env.AWS_REGION || 'us-east-1';
const bucketName = process.env.TARGET_BUCKET_NAME || `vulnerable-scan-bucket-${Date.now()}`;
const functionName = process.env.TARGET_LAMBDA_NAME || `vulnerable-scan-function-${Date.now()}`;
const roleName = `VulnerableLambdaRole-${Date.now()}`;
const distributionCallerReference = `dist-${Date.now()}`;

const s3Client = new S3Client({ region });
const iamClient = new IAMClient({ region });
const lambdaClient = new LambdaClient({ region });
const cloudfrontClient = new CloudFrontClient({ region });
const cloudtrailClient = new CloudTrailClient({ region });

async function createZipBuffer() {
  const archive = archiver('zip');
  const buffers = [];

  archive.on('data', chunk => buffers.push(chunk));
  archive.append(`exports.handler = async () => ({ statusCode: 200, body: 'Hello from vulnerable Lambda' });`, { name: 'index.js' });
  archive.finalize();

  await finished(archive);
  return Buffer.concat(buffers);
}

async function createBucket() {
  console.log(`Creating S3 bucket ${bucketName}...`);
  await s3Client.send(new CreateBucketCommand({ Bucket: bucketName }));
  await s3Client.send(new PutBucketAclCommand({ Bucket: bucketName, ACL: 'public-read' }));

  const publicPolicy = {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'PublicReadGetObject',
        Effect: 'Allow',
        Principal: '*',
        Action: 's3:GetObject',
        Resource: `arn:aws:s3:::${bucketName}/*`
      }
    ]
  };

  await s3Client.send(new PutBucketPolicyCommand({ Bucket: bucketName, Policy: JSON.stringify(publicPolicy) }));
  console.log('Public bucket created and configured.');
}

async function createLambdaRole() {
  console.log(`Creating IAM role ${roleName}...`);
  const assumeRolePolicy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: 'lambda.amazonaws.com' },
        Action: 'sts:AssumeRole'
      }
    ]
  };

  const role = await iamClient.send(new CreateRoleCommand({
    RoleName: roleName,
    AssumeRolePolicyDocument: JSON.stringify(assumeRolePolicy)
  }));

  await iamClient.send(new AttachRolePolicyCommand({ RoleName: roleName, PolicyArn: 'arn:aws:iam::aws:policy/AdministratorAccess' }));
  await iamClient.send(new AttachRolePolicyCommand({ RoleName: roleName, PolicyArn: 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole' }));

  console.log('IAM role created and attached with AdministratorAccess.');
  return role.Role.Arn;
}

async function createLambdaFunction(roleArn) {
  console.log(`Creating Lambda function ${functionName}...`);
  const zipBuffer = await createZipBuffer();

  await lambdaClient.send(new CreateFunctionCommand({
    FunctionName: functionName,
    Runtime: 'nodejs18.x',
    Role: roleArn,
    Handler: 'index.handler',
    Code: { ZipFile: zipBuffer }
  }));

  console.log('Lambda function created.');
}

async function createCloudFrontDistribution() {
  console.log('Creating CloudFront distribution...');
  const distributionConfig = {
    CallerReference: distributionCallerReference,
    Comment: 'Vulnerable distribution created for scanning',
    Enabled: true,
    Origins: {
      Quantity: 1,
      Items: [
        {
          Id: 'S3Origin',
          DomainName: `${bucketName}.s3.amazonaws.com`,
          S3OriginConfig: {
            OriginAccessIdentity: ''
          }
        }
      ]
    },
    DefaultCacheBehavior: {
      TargetOriginId: 'S3Origin',
      ViewerProtocolPolicy: 'allow-all',
      TrustedSigners: { Enabled: false, Quantity: 0 },
      ForwardedValues: { QueryString: false, Cookies: { Forward: 'none' } },
      MinTTL: 0,
      DefaultTTL: 86400,
      MaxTTL: 31536000
    },
    ViewerCertificate: { CloudFrontDefaultCertificate: true },
    HttpVersion: 'http2'
  };

  const result = await cloudfrontClient.send(new CreateDistributionCommand({ DistributionConfig: distributionConfig }));
  console.log('CloudFront distribution created:', result.Distribution && result.Distribution.Id);
}

async function enableCloudTrail() {
  try {
    console.log('Enabling CloudTrail...');
    const trailName = `vulnerable-trail-${Date.now()}`;
    await cloudtrailClient.send(new CreateTrailCommand({
      Name: trailName,
      S3BucketName: bucketName,
      IsMultiRegionTrail: true,
      IncludeGlobalServiceEvents: true
    }));
    await cloudtrailClient.send(new StartLoggingCommand({ Name: trailName }));
    console.log('CloudTrail enabled and logging.');
  } catch (error) {
    console.warn('CloudTrail setup failed:', error.message);
  }
}

async function runSetup() {
  try {
    await createBucket();
    const roleArn = await createLambdaRole();
    await createLambdaFunction(roleArn);
    await createCloudFrontDistribution();
    await enableCloudTrail();
    console.log('Vulnerable AWS environment setup complete.');
    console.log('TARGET_BUCKET_NAME=', bucketName);
    console.log('TARGET_LAMBDA_NAME=', functionName);
  } catch (error) {
    console.error('Failed to create vulnerable AWS resources:', error.message);
  }
}

runSetup();
