const { LambdaClient, GetFunctionCommand } = require('@aws-sdk/client-lambda');
const { IAMClient, ListRolePoliciesCommand, GetRolePolicyCommand, ListAttachedRolePoliciesCommand, GetPolicyCommand, GetPolicyVersionCommand } = require('@aws-sdk/client-iam');

const lambdaClient = new LambdaClient({ region: process.env.AWS_REGION || 'us-east-1' });
const iamClient = new IAMClient({ region: process.env.AWS_REGION || 'us-east-1' });

function normalizeArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function checkPolicyDocument(policyDocument) {
  const document = typeof policyDocument === 'string' ? JSON.parse(decodeURIComponent(policyDocument)) : policyDocument;
  const statements = normalizeArray(document.Statement);

  return statements.some(statement => {
    if (!statement || statement.Effect !== 'Allow') {
      return false;
    }

    const actions = normalizeArray(statement.Action);
    const resources = normalizeArray(statement.Resource);

    const actionWildcard = actions.some(action => action === '*' || action.endsWith(':*'));
    const resourceWildcard = resources.some(resource => resource === '*' || resource.endsWith(':*'));

    return actionWildcard || resourceWildcard;
  });
}

async function analyzeRole(roleArn) {
  if (!roleArn) {
    return { roleArn: null, weakRole: false };
  }

  const roleName = roleArn.split('/').pop();
  let weakRole = false;

  try {
    const inlinePolicies = await iamClient.send(new ListRolePoliciesCommand({ RoleName: roleName }));
    for (const policyName of inlinePolicies.PolicyNames || []) {
      const policy = await iamClient.send(new GetRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
      if (checkPolicyDocument(policy.PolicyDocument)) {
        weakRole = true;
        break;
      }
    }
  } catch (error) {
    console.warn('IAM inline policy check failed:', error.message);
  }

  try {
    const attachedPolicies = await iamClient.send(new ListAttachedRolePoliciesCommand({ RoleName: roleName }));
    for (const attachedPolicy of attachedPolicies.AttachedPolicies || []) {
      const policy = await iamClient.send(new GetPolicyCommand({ PolicyArn: attachedPolicy.PolicyArn }));
      const version = await iamClient.send(new GetPolicyVersionCommand({ PolicyArn: attachedPolicy.PolicyArn, VersionId: policy.Policy.DefaultVersionId }));
      if (checkPolicyDocument(version.PolicyVersion.Document)) {
        weakRole = true;
        break;
      }
    }
  } catch (error) {
    console.warn('IAM attached policy check failed:', error.message);
  }

  return { roleArn, weakRole };
}

async function scanLambda() {
  const functionName = process.env.TARGET_LAMBDA_NAME;
  if (!functionName) {
    return { functionName: null, roleArn: null, weakRole: false };
  }

  try {
    const response = await lambdaClient.send(new GetFunctionCommand({ FunctionName: functionName }));
    const roleArn = response.Configuration && response.Configuration.Role;
    const analysis = await analyzeRole(roleArn);
    return {
      functionName,
      roleArn: analysis.roleArn,
      weakRole: analysis.weakRole
    };
  } catch (error) {
    console.warn('Lambda scan failed:', error.message);
    return { functionName, roleArn: null, weakRole: false };
  }
}

module.exports = { scanLambda };
