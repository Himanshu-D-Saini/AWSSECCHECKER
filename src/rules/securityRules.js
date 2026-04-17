function runSecurityRules(results) {
  const issues = [];

  if (results.s3.public) {
    issues.push('S3 bucket is public');
  }

  if (!results.s3.encrypted) {
    issues.push('S3 bucket is unencrypted');
  }

  if (results.lambda.weakRole) {
    issues.push('Lambda role is too permissive');
  }

  if (results.cloudfront.originPublic) {
    issues.push('CloudFront origin is not restricted');
  }

  return issues;
}

module.exports = runSecurityRules;
