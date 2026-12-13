/**
 * Heartcare EHR: turn the FHIR resources of one patient into the rows of the patient summary.
 * Pure functions, so they can be tested without a FHIR server.
 */

// Short labels for the LOINC codes the Heartcare FHIR Server uses, in the order they are shown.
// A code not in the list is shown after these, with the display text the server gives.
export const RESULT_LABELS = [
  ['10230-1', 'LVEF'],
  ['85354-9', 'Blood pressure'],
  ['8867-4', 'Heart rate'],
  ['33762-6', 'NT-proBNP'],
  ['2823-3', 'Potassium'],
  ['2951-2', 'Sodium'],
  ['14682-9', 'Creatinine'],
  ['98979-8', 'eGFR'],
  ['718-7', 'Hemoglobin'],
  ['4548-4', 'HbA1c'],
  ['3016-3', 'TSH'],
  ['2276-4', 'Ferritin'],
  ['2502-3', 'Transferrin saturation'],
];

const NYHA_LOINC = '88020-3';
const LABEL_BY_CODE = new Map(RESULT_LABELS);
const ORDER_BY_CODE = new Map(RESULT_LABELS.map(([code], i) => [code, i]));

// SNOMED displays end with a semantic tag such as "(finding)" or "(disorder)"; it means nothing to the reader here
const untag = (text) => text.replace(/\s*\((finding|disorder|situation|observable entity|procedure)\)\s*$/i, '');

const resources = (bundle) => ((bundle && bundle.entry) || []).map((e) => e.resource).filter(Boolean);
const firstCoding = (concept) => (concept && concept.coding && concept.coding[0]) || {};
const conceptText = (concept) => untag((concept && (concept.text || firstCoding(concept).display)) || 'Unknown');
const statusCode = (concept) => firstCoding(concept).code;

/** Whole days from an ISO date to today (both read as local dates). */
export function daysAgo(isoDate, today = new Date()) {
  if (!isoDate) { return null; }
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const then = new Date(y, m - 1, d);
  const now = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((now - then) / 86400000);
}

function quantity(q) {
  if (!q || q.value === undefined) { return ''; }
  return q.unit ? `${q.value} ${q.unit}` : `${q.value}`;
}

function observationValue(obs) {
  if (obs.valueQuantity) { return quantity(obs.valueQuantity); }
  if (obs.valueCodeableConcept) { return conceptText(obs.valueCodeableConcept); }
  if (obs.valueString) { return obs.valueString; }
  if (Array.isArray(obs.component) && obs.component.length === 2) {
    const [a, b] = obs.component.map((c) => c.valueQuantity || {});
    if (a.value !== undefined && b.value !== undefined) { return `${a.value}/${b.value} ${a.unit || ''}`.trim(); }
  }
  return '';
}

/** "New York Heart Association Classification - Class III" becomes "Class III". */
function nyhaClass(text) {
  const m = /class\s+(IV|I{1,3})\b/i.exec(text || '');
  return m ? `Class ${m[1].toUpperCase()}` : text;
}

/**
 * Diagnoses and findings. Conditions marked "refuted" (signs the chart says are absent) are listed apart,
 * so the reader sees both what is present and what was looked for and not found.
 */
export function summarizeProblems(conditionBundle, observationBundle) {
  const present = [];
  const absent = [];
  resources(conditionBundle).forEach((c) => {
    const text = conceptText(c.code);
    if (statusCode(c.verificationStatus) === 'refuted') { absent.push(text); } else { present.push(text); }
  });
  const nyha = resources(observationBundle).find((o) => firstCoding(o.code).code === NYHA_LOINC);
  return {
    present,
    absent,
    nyha: nyha ? { value: nyhaClass(observationValue(nyha)), date: nyha.effectiveDateTime } : null,
  };
}

/** Active medication orders with their dose. */
export function summarizeMedications(medicationBundle) {
  return resources(medicationBundle)
    .filter((m) => !m.status || m.status === 'active')
    .map((m) => ({
      name: conceptText(m.medicationCodeableConcept),
      dose: (m.dosageInstruction && m.dosageInstruction[0] && m.dosageInstruction[0].text) || '',
    }));
}

/**
 * The newest result for each code, in a fixed clinical order, plus findings without a value (such as the ECG rhythm)
 * and the studies on record. NYHA class is left out: it is shown with the problems.
 */
export function summarizeResults(observationBundle, reportBundle) {
  const newest = new Map();
  resources(observationBundle).forEach((o) => {
    const code = firstCoding(o.code).code || conceptText(o.code);
    if (code === NYHA_LOINC) { return; }
    const known = newest.get(code);
    if (!known || (o.effectiveDateTime || '') > (known.effectiveDateTime || '')) { newest.set(code, o); }
  });
  const rows = [...newest.entries()].map(([code, o]) => {
    const value = observationValue(o);
    let label = LABEL_BY_CODE.get(code) || conceptText(o.code);
    let shown = value || 'Recorded';
    const colon = label.indexOf(': ');
    if (!value && colon > 0) {
      // A finding with no value, such as "Electrocardiogram: sinus rhythm": the part after the colon is the result
      shown = label.slice(colon + 2);
      shown = shown.charAt(0).toUpperCase() + shown.slice(1);
      label = label.slice(0, colon);
    }
    return {
      code,
      label,
      value: shown,
      date: o.effectiveDateTime,
      order: ORDER_BY_CODE.has(code) ? ORDER_BY_CODE.get(code) : RESULT_LABELS.length,
    };
  });
  rows.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));

  const studies = resources(reportBundle)
    .map((r) => ({ label: conceptText(r.code), date: r.effectiveDateTime }))
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { rows, studies };
}

/** Allergy line: the recorded allergies, or "No known drug allergy", or nothing recorded. */
export function summarizeAllergies(allergyBundle) {
  const list = resources(allergyBundle).map((a) => conceptText(a.code));
  return list.length ? list : ['No allergy information recorded'];
}

/** The one-line description the Heartcare FHIR Server keeps in Patient.text, without the HTML around it. */
export function patientDescription(patient) {
  const div = patient && patient.text && patient.text.div;
  return div ? div.replace(/<[^>]*>/g, '').trim() : '';
}
