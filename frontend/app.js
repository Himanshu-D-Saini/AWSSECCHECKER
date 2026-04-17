const analyzeBtn = document.getElementById('analyzeBtn');
const resultPanel = document.getElementById('resultPanel');
const summary = document.getElementById('summary');
const issues = document.getElementById('issues');

analyzeBtn.addEventListener('click', async () => {
  analyzeBtn.disabled = true;
  analyzeBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analyzing...';
  resultPanel.hidden = true;

  try {
    const response = await fetch('/analyze');
    const data = await response.json();

    if (response.ok) {
      displayResults(data);
    } else {
      displayError(data.error || 'Unknown error occurred');
    }
  } catch (error) {
    displayError(`Request failed: ${error.message}`);
  } finally {
    analyzeBtn.disabled = false;
    analyzeBtn.innerHTML = '<i class="fas fa-search"></i> Analyze Resources';
  }
});

function displayResults(data) {
  // Display summary
  summary.textContent = data.ai.summary;

  // Clear previous issues
  issues.innerHTML = '';

  // Display issues
  if (data.ai.recommendations && data.ai.recommendations.length > 0) {
    data.ai.recommendations.forEach(rec => {
      const card = document.createElement('div');
      card.className = 'issue-card high-risk'; // Assuming all are high-risk for now

      card.innerHTML = `
        <div class="issue-title"><i class="fas fa-exclamation-triangle"></i> ${rec.issue}</div>
        <div class="issue-risk"><strong>Risk:</strong> ${rec.risk}</div>
        <div class="issue-fix"><strong>Fix:</strong> ${rec.fix}</div>
      `;

      issues.appendChild(card);
    });
  } else {
    issues.innerHTML = '<p>No security issues found. Your AWS resources appear to be configured securely!</p>';
  }

  resultPanel.hidden = false;
}

function displayError(message) {
  summary.textContent = 'An error occurred during the scan.';
  issues.innerHTML = `<div class="issue-card"><div class="issue-title"><i class="fas fa-times-circle"></i> Error</div><div>${message}</div></div>`;
  resultPanel.hidden = false;
}
