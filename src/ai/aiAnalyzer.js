const OpenAI = require('openai');

const client = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const fallback = {
  'S3 bucket is public': {
    risk: 'Public data disclosure and unauthorized access',
    fix: 'Disable public access, enforce bucket policies, and apply least-privilege controls.'
  },
  'S3 bucket is unencrypted': {
    risk: 'Sensitive data can be exposed if the bucket is compromised',
    fix: 'Enable default encryption for the bucket using SSE-S3 or SSE-KMS.'
  },
  'Lambda role is too permissive': {
    risk: 'Compromised Lambda may escalate privileges across AWS',
    fix: 'Use least-privilege IAM policies and remove wildcard permissions.'
  },
  'CloudFront origin is not restricted': {
    risk: 'Public origin access can bypass distribution controls',
    fix: 'Use Origin Access Identity or OAC and restrict bucket origin access.'
  }
};

async function analyzeIssues(issues) {
  if (!issues || issues.length === 0) {
    return {
      summary: 'No issues detected. The scanned resources appear configured securely.',
      recommendations: []
    };
  }

  if (!client) {
    return {
      summary: 'AI integration disabled. Showing local analysis for detected issues.',
      recommendations: issues.map(issue => ({ issue, risk: fallback[issue]?.risk || 'Unknown risk', fix: fallback[issue]?.fix || 'Review the resource configuration and apply least-privilege.' }))
    };
  }

  try {
    const message = `You are a cloud security advisor. For the following AWS security issues, return a JSON object with an array named \"recommendations\". Each recommendation should include \"issue\", \"risk\", and \"fix\". Issues: ${issues.join(', ')}`;
    const response = await client.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        { role: 'system', content: 'You are an AWS security analyst.' },
        { role: 'user', content: message }
      ],
      temperature: 0.2,
      max_tokens: 250
    });

    const text = response.choices?.[0]?.message?.content || '';
    let parsed = null;

    try {
      parsed = JSON.parse(text);
    } catch (error) {
      // fallback to seeded recommendations if parsing fails
    }

    if (parsed && Array.isArray(parsed.recommendations)) {
      return {
        summary: 'AI analysis completed successfully.',
        recommendations: parsed.recommendations
      };
    }

    return {
      summary: text.trim() || 'AI returned a response that could not be parsed exactly.',
      recommendations: issues.map(issue => ({ issue, risk: fallback[issue]?.risk || 'Unknown risk', fix: fallback[issue]?.fix || 'Review the resource configuration and apply least-privilege.' }))
    };
  } catch (error) {
    console.warn('AI analysis failed:', error.message);
    return {
      summary: 'AI analysis failed. Using local fallback recommendations.',
      recommendations: issues.map(issue => ({ issue, risk: fallback[issue]?.risk || 'Unknown risk', fix: fallback[issue]?.fix || 'Review the resource configuration and apply least-privilege.' }))
    };
  }
}

module.exports = analyzeIssues;
