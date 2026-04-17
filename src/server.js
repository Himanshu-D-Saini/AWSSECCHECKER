const express = require('express');
const path = require('path');
const dotenv = require('dotenv');
const s3Scanner = require('./scanner/s3Scanner');
const lambdaScanner = require('./scanner/lambdaScanner');
const cloudfrontScanner = require('./scanner/cloudfrontScanner');
const runSecurityRules = require('./rules/securityRules');
const analyzeWithAi = require('./ai/aiAnalyzer');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.get('/analyze', async (req, res) => {
  try {
    const [s3, lambda, cloudfront] = await Promise.allSettled([
      s3Scanner.scanS3().catch(err => ({ error: err.message })),
      lambdaScanner.scanLambda().catch(err => ({ error: err.message })),
      cloudfrontScanner.scanCloudFront().catch(err => ({ error: err.message }))
    ]);

    const scanResults = {
      s3: s3.status === 'fulfilled' ? s3.value : s3.reason,
      lambda: lambda.status === 'fulfilled' ? lambda.value : lambda.reason,
      cloudfront: cloudfront.status === 'fulfilled' ? cloudfront.value : cloudfront.reason
    };

    const issues = runSecurityRules(scanResults);
    const ai = await analyzeWithAi(issues);

    return res.json({ scanResults, issues, ai });
  } catch (error) {
    console.error('Analyze error:', error);
    return res.status(500).json({ error: 'Failed to analyze AWS resources', details: error.message });
  }
});

app.listen(port, () => {
  console.log(`AWS security scanner running on http://localhost:${port}`);
});
