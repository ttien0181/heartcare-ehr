import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import axios from 'axios';

import styles from './patient-summary.css';
import {
  daysAgo, patientDescription, summarizeAllergies, summarizeMedications, summarizeProblems, summarizeResults,
} from '../../utils/patient-summary-data';

const propTypes = {
  /** The patient in context, as kept in the store (id, name, birthDate and the Patient resource) */
  patient: PropTypes.object.isRequired,
  /** Base URL of the FHIR server in context */
  fhirServer: PropTypes.string,
  /** Access token from a SMART launch, if any */
  accessToken: PropTypes.object,
  /** True when the CDS Developer Panel is open and the chart has half the page */
  isNarrow: PropTypes.bool,
  /** Shown between the banner and the chart boxes (Patient View puts the cards there on a narrow page) */
  between: PropTypes.node,
};

const SEARCHES = {
  conditions: 'Condition?patient={id}',
  medications: 'MedicationRequest?patient={id}&status=active',
  observations: 'Observation?patient={id}&_sort=-date&_count=200',
  reports: 'DiagnosticReport?patient={id}',
  allergies: 'AllergyIntolerance?patient={id}',
};

function ageInYears(birthDate) {
  if (!birthDate) { return null; }
  const born = new Date(birthDate);
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  if (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())) {
    age -= 1;
  }
  return age;
}

function When({ date }) {
  if (!date) { return null; }
  const days = daysAgo(date);
  let ago = `${days}d ago`;
  if (days === 0) { ago = 'today'; } else if (days === 1) { ago = 'yesterday'; }
  return (
    <span className={styles.when}>
      {date.slice(0, 10)}
      <span className={styles.ago}>{` (${ago})`}</span>
    </span>
  );
}
When.propTypes = { date: PropTypes.string };

/**
 * Heartcare EHR: a short chart summary above the cards (problems, active medications, recent results), so the reader
 * can see the data the cards talk about. Read straight from the FHIR server in context; the CDS Service is not involved.
 */
export const PatientSummary = ({
  patient, fhirServer, accessToken, isNarrow, between,
}) => {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!fhirServer || !patient.id) { return undefined; }
    setData(null);
    setFailed(false);
    const headers = { Accept: 'application/json+fhir' };
    if (accessToken && accessToken.access_token) { headers.Authorization = `Bearer ${accessToken.access_token}`; }
    const keys = Object.keys(SEARCHES);
    Promise.all(keys.map((k) => axios({
      method: 'get',
      url: `${fhirServer}/${SEARCHES[k].replace('{id}', encodeURIComponent(patient.id))}`,
      headers,
    }).then((r) => r.data).catch(() => null)))
      .then((bundles) => {
        if (cancelled) { return; }
        const b = Object.fromEntries(keys.map((k, i) => [k, bundles[i]]));
        if (bundles.every((x) => x === null)) { setFailed(true); return; }
        setData({
          problems: summarizeProblems(b.conditions, b.observations),
          medications: summarizeMedications(b.medications),
          results: summarizeResults(b.observations, b.reports),
          allergies: summarizeAllergies(b.allergies),
        });
      });
    return () => { cancelled = true; };
  }, [fhirServer, patient.id, accessToken]);

  const resource = patient.patientResource || {};
  const age = ageInYears(patient.birthDate);
  const facts = [
    resource.gender && resource.gender.charAt(0).toUpperCase() + resource.gender.slice(1),
    age !== null && `${age} years`,
    patient.birthDate && `DOB ${patient.birthDate}`,
    patient.id && `ID ${patient.id}`,
  ].filter(Boolean);
  const description = patientDescription(resource);

  return (
    <section className={styles.summary} aria-label="Patient summary">
      <div className={styles.banner}>
        <h2 className={styles.name}>{patient.name || 'Missing Name'}</h2>
        <span className={styles.facts}>{facts.join(', ')}</span>
      </div>
      {description && (
        <p className={styles.description}>
          <strong>Demo case: </strong>
          {description}
        </p>
      )}

      {between}

      {failed && <p className={styles.muted}>Could not read the chart from the FHIR server.</p>}
      {!failed && !data && <p className={styles.muted}>Loading chart…</p>}
      {data && (
        <div className={isNarrow ? `${styles.grid} ${styles.narrow}` : styles.grid}>
          <div className={styles.box}>
            <h3>Problems</h3>
            {data.problems.present.length ? (
              <ul>{data.problems.present.map((p) => <li key={p}>{p}</li>)}</ul>
            ) : <p className={styles.muted}>None recorded</p>}
            {data.problems.nyha && (
              <p className={styles.line}>
                <strong>NYHA: </strong>
                {data.problems.nyha.value}
                {' '}
                <When date={data.problems.nyha.date} />
              </p>
            )}
            {data.problems.absent.length > 0 && (
              <p className={styles.line}>
                <strong>Not present: </strong>
                {data.problems.absent.join(', ')}
              </p>
            )}
            <p className={styles.line}>
              <strong>Allergies: </strong>
              {data.allergies.join(', ')}
            </p>
          </div>

          <div className={styles.box}>
            <h3>Active medications</h3>
            {data.medications.length ? (
              <ul>
                {data.medications.map((m) => (
                  <li key={m.name}>
                    {m.name}
                    {m.dose && <span className={styles.dose}>{m.dose}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className={styles.muted}>None recorded</p>}
          </div>

          <div className={`${styles.box} ${styles.wide}`}>
            <h3>Recent results</h3>
            {data.results.rows.length ? (
              <table className={styles.results}>
                <tbody>
                  {data.results.rows.map((r) => (
                    <tr key={r.code}>
                      <th scope="row">{r.label}</th>
                      <td className={styles.value}>{r.value}</td>
                      <td><When date={r.date} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className={styles.muted}>None recorded</p>}
            {data.results.studies.length > 0 && (
              <p className={styles.line}>
                <strong>Studies: </strong>
                {data.results.studies.map((s, i) => (
                  <span key={`${s.label}-${s.date}`}>
                    {i > 0 && '; '}
                    {s.label}
                    {' '}
                    <When date={s.date} />
                  </span>
                ))}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

PatientSummary.propTypes = propTypes;

const mapStateToProps = (state, ownProps) => ({
  patient: state.patientState.currentPatient,
  fhirServer: state.fhirServerState.currentFhirServer,
  accessToken: state.fhirServerState.accessToken,
  isNarrow: Boolean(ownProps.narrow) || state.hookState.isContextVisible,
});

export default connect(mapStateToProps)(PatientSummary);
