export function assessResult(result) {
  const checks = [];
  const warnings = [];
  const available = result.facts?.available !== false;
  if (!available) warnings.push(`${result.title}: the source did not return usable data.`);
  if (result.databaseCheck) {
    checks.push({
      layer: 'database',
      label: result.databaseCheck.message,
      passed: result.databaseCheck.passed,
    });
  } else if (available) {
    warnings.push(`${result.title}: independent database reconciliation is unavailable for this tool.`);
  }

  const kpis = (result.kpis || []).map(({ check, ...card }) => {
    const value = Number.isFinite(card.value) ? card.value : null;
    const referenceValue = Number.isFinite(check?.referenceValue) ? check.referenceValue : null;
    const difference = value === null || referenceValue === null
      ? null : Math.round((value - referenceValue) * 100) / 100;
    const validationStatus = difference === null ? 'unavailable' : difference === 0 ? 'verified' : 'failed';
    const item = {
      ...card,
      value,
      unit: card.unit || '',
      formula: check?.formula || card.note || '',
      source: check?.source || result.sources?.[0] || '',
      referenceValue,
      referenceKind: check?.referenceKind || (check ? 'database' : ''),
      difference,
      validationStatus,
    };
    if (difference !== null) {
      checks.push({ ...item, layer: 'calculation', passed: difference === 0 });
    }
    return item;
  });
  if (available && kpis.some((card) => card.validationStatus === 'unavailable')) {
    warnings.push(`${result.title}: some KPIs have no equivalent ERP report comparison.`);
  }
  return { result: { ...result, kpis }, available, checks, warnings };
}

export function evidenceFor(results) {
  return results.flatMap((result, reportIndex) => (result.kpis || []).flatMap((card, index) => {
    if (card.validationStatus === 'failed') return [];
    // Display strings may contain party names or codes. Only accept quantitative KPI displays.
    if (!/^[-+\s₹\d,.%]+$/.test(card.display) || !/\d/.test(card.display)) return [];
    return [{
      id: `r${reportIndex + 1}k${index + 1}`,
      tool: result.tool,
      label: card.label,
      display: card.display,
      period: result.period ? { from: result.period.from, to: result.period.to } : null,
      status: card.validationStatus,
    }];
  }));
}

export function selectedEvidence(input, evidence) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 1
    || !Array.isArray(input.evidenceIds) || input.evidenceIds.length < 1 || input.evidenceIds.length > 6
    || new Set(input.evidenceIds).size !== input.evidenceIds.length) return null;
  const known = new Map(evidence.map((row) => [row.id, row]));
  const selected = input.evidenceIds.map((id) => known.get(id));
  return selected.every(Boolean) ? selected : null;
}

export function validationFor({ assessments, failures, corrections, aiReviewed, reviewFailed, warnings = [] }) {
  const checks = assessments.flatMap((entry) => entry.checks);
  const retrieved = assessments.some((entry) => entry.available);
  const kept = assessments.filter((entry) => entry.available && entry.checks.every((check) => check.passed));
  const databaseVerified = kept.length > 0 && kept.length === assessments.length
    && kept.every((entry) => entry.checks.some((check) => check.layer === 'database' && check.passed));
  const calculationVerified = kept.length > 0 && kept.length === assessments.length
    && kept.every((entry) => entry.result.kpis.length > 0
      && entry.result.kpis.every((card) => card.validationStatus === 'verified'));
  const reportReconciled = calculationVerified && kept.every((entry) =>
    entry.result.kpis.every((card) => card.referenceKind === 'erp_report'));
  const aiCheck = aiReviewed || reviewFailed ? [{
    layer: 'interpretation',
    label: aiReviewed ? 'Independent evidence selection review' : 'Interpretation review failed',
    passed: aiReviewed,
  }] : [];
  const permissionDenied = failures.some((failure) => failure.status === 403);
  const permissionCheck = retrieved || permissionDenied
    ? [{ layer: 'permission', label: 'Source permissions', passed: !permissionDenied }]
    : [];
  const allChecks = [...checks, ...aiCheck, ...permissionCheck];
  const checksFailed = allChecks.filter((check) => !check.passed).length;
  const status = !kept.length ? (checksFailed ? 'failed' : 'unavailable')
    : databaseVerified && reportReconciled && aiReviewed && !failures.length && !checksFailed
      ? 'verified' : 'partially_verified';
  return {
    status,
    databaseVerified,
    calculationVerified,
    aiReviewed,
    checksPassed: allChecks.length - checksFailed,
    checksFailed,
    checks: allChecks,
    discrepancies: allChecks.filter((check) => !check.passed),
    corrections,
    warnings: [...new Set([
      ...warnings,
      ...assessments.flatMap((entry) => entry.warnings),
      ...failures.map((failure) => failure.message),
    ])],
    steps: {
      databaseConnection: 'passed',
      dataRetrieval: retrieved ? 'passed' : 'unavailable',
      permission: permissionDenied ? 'failed' : retrieved ? 'passed' : 'unavailable',
      calculation: calculationVerified ? 'passed' : checks.some((check) => check.layer === 'calculation' && !check.passed) ? 'failed' : 'unavailable',
      reconciliation: reportReconciled ? 'passed' : checks.some((check) =>
        check.referenceKind === 'erp_report' && !check.passed) ? 'failed' : 'unavailable',
      interpretation: aiReviewed ? 'passed' : reviewFailed ? 'failed' : 'unavailable',
    },
    validatedAt: allChecks.length ? new Date().toISOString() : null,
  };
}
