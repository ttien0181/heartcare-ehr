import {
  daysAgo, patientDescription, summarizeAllergies, summarizeMedications, summarizeProblems, summarizeResults,
} from '../../src/utils/patient-summary-data';

const bundle = (...resources) => ({ resourceType: 'Bundle', entry: resources.map((resource) => ({ resource })) });
const obs = (code, date, value) => ({
  resourceType: 'Observation', code: { coding: [{ code, display: `long name ${code}` }] }, effectiveDateTime: date, ...value,
});
const qty = (value, unit) => ({ valueQuantity: { value, unit } });

describe('patient summary data', () => {
  it('counts whole days back from today', () => {
    expect(daysAgo('2026-12-10', new Date(2026, 11, 13, 22, 0))).toBe(3);
    expect(daysAgo(undefined)).toBeNull();
  });

  it('keeps refuted signs apart from diagnoses and reads the NYHA class', () => {
    const conditions = bundle(
      { code: { text: 'Heart failure' }, verificationStatus: { coding: [{ code: 'confirmed' }] } },
      { code: { text: 'Oedema (finding)' }, verificationStatus: { coding: [{ code: 'refuted' }] } },
    );
    const observations = bundle(obs('88020-3', '2026-12-11', {
      valueCodeableConcept: { text: 'New York Heart Association Classification - Class III (finding)' },
    }));
    expect(summarizeProblems(conditions, observations)).toEqual({
      present: ['Heart failure'], absent: ['Oedema'], nyha: { value: 'Class III', date: '2026-12-11' },
    });
  });

  it('lists active medications with the dose text', () => {
    const meds = bundle(
      { status: 'active', medicationCodeableConcept: { text: 'Enalapril 10 mg' }, dosageInstruction: [{ text: '10 mg, 2 time(s) a day' }] },
      { status: 'stopped', medicationCodeableConcept: { text: 'Old drug' } },
    );
    expect(summarizeMedications(meds)).toEqual([{ name: 'Enalapril 10 mg', dose: '10 mg, 2 time(s) a day' }]);
  });

  it('keeps the newest result per code, in clinical order with short labels, and joins blood pressure', () => {
    const observations = bundle(
      obs('2823-3', '2026-01-01', qty(4.1, 'mmol/L')),
      obs('2823-3', '2026-12-11', qty(5.8, 'mmol/L')),
      obs('10230-1', '2026-10-14', qty(30, '%')),
      obs('85354-9', '2026-12-11', {
        component: [{ valueQuantity: { value: 108, unit: 'mmHg' } }, { valueQuantity: { value: 64, unit: 'mmHg' } }],
      }),
      {
        resourceType: 'Observation',
        code: { coding: [{ code: '426783006', display: 'Electrocardiogram: sinus rhythm (finding)' }] },
        effectiveDateTime: '2026-12-11',
      },
      obs('88020-3', '2026-12-11', { valueCodeableConcept: { text: 'NYHA class III' } }),
    );
    const reports = bundle(
      { code: { text: 'US Heart Transthoracic' }, effectiveDateTime: '2026-10-14' },
      { code: { text: 'EKG study' }, effectiveDateTime: '2026-12-11' },
    );
    const { rows, studies } = summarizeResults(observations, reports);
    expect(rows.map((r) => [r.label, r.value, r.date])).toEqual([
      ['LVEF', '30 %', '2026-10-14'],
      ['Blood pressure', '108/64 mmHg', '2026-12-11'],
      ['Potassium', '5.8 mmol/L', '2026-12-11'],
      ['Electrocardiogram', 'Sinus rhythm', '2026-12-11'],
    ]);
    expect(studies.map((s) => s.label)).toEqual(['EKG study', 'US Heart Transthoracic']);
  });

  it('says when no allergy is recorded', () => {
    expect(summarizeAllergies(null)).toEqual(['No allergy information recorded']);
    expect(summarizeAllergies(bundle({ code: { text: 'No known drug allergy' } }))).toEqual(['No known drug allergy']);
  });

  it('strips the HTML around the case description', () => {
    expect(patientDescription({ text: { div: '<div xmlns="x">HFrEF, potassium 5.8.</div>' } })).toBe('HFrEF, potassium 5.8.');
    expect(patientDescription({})).toBe('');
  });
});
