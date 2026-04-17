# AWS Security Scanner

A Node.js project that scans AWS resources for intentional security misconfigurations, applies rule-based analysis, and provides AI explanations.

## Features

- `src/scanner/` for fetching AWS resource configuration
- `src/rules/securityRules.js` to detect issues
- `src/ai/aiAnalyzer.js` to generate risk/fix suggestions
- `src/server.js` backend API with `/analyze`
- `frontend/` UI to run analysis and display results
- `src/setup/createVulnerableAwsResources.js` to create intentionally vulnerable AWS resources

## Setup

1. Copy `.env.example` to `.env` and set the values.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the server:
   ```bash
   npm start
   ```
4. Open `frontend/index.html` in the browser or visit `http://localhost:3000`.

## Environment variables

- `AWS_REGION` (required)
- `TARGET_BUCKET_NAME` (optional)
- `TARGET_LAMBDA_NAME` (optional)
- `TARGET_DISTRIBUTION_ID` (optional)
- `OPENAI_API_KEY` (optional)

### Optional setup script

Use `npm run create-vulnerable` to create a vulnerable S3 bucket, Lambda function, CloudFront distribution, and CloudTrail trail when AWS credentials are configured.

> This project is built to work with real AWS resources when configured correctly.
