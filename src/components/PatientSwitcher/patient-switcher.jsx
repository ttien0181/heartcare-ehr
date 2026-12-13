import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import ListItemText from '@mui/material/ListItemText';

import retrieveAllPatientIds from '../../retrieve-data-helpers/all-patient-retrieval';
import retrievePatient from '../../retrieve-data-helpers/patient-retrieval';

const propTypes = {
  /** The identifier of the Patient in context */
  patientId: PropTypes.string,
  /** Base URL of the FHIR server in context; the list is read again when it changes */
  fhirServer: PropTypes.string,
};

/**
 * Heartcare EHR: a patient list in the header, so the presenter can move between the demo cases in one click.
 * Each entry shows the patient's ID and name, and in the open list the case description from the FHIR server.
 * The gear menu's Change Patient still works as before.
 */
export const PatientSwitcher = ({ patientId, fhirServer }) => {
  const [patients, setPatients] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    retrieveAllPatientIds()
      .then((list) => { if (!cancelled) { setPatients(list); } })
      .catch(() => { if (!cancelled) { setPatients([]); } });
    return () => { cancelled = true; };
  }, [fhirServer]);

  if (!patients.length) { return null; }
  const known = patients.some((p) => p.id === patientId);

  const onChange = async (e) => {
    const id = e.target.value;
    if (!id || id === patientId) { return; }
    setBusy(true);
    try {
      await retrievePatient(id);
    } catch {
      // The Change Patient dialog reports errors; here the list simply stays on the current patient
    }
    setBusy(false);
  };

  return (
    <Select
      value={known ? patientId : ''}
      onChange={onChange}
      disabled={busy}
      displayEmpty
      size="small"
      inputProps={{ 'aria-label': 'Patient' }}
      renderValue={(id) => {
        const p = patients.find((x) => x.id === id);
        return p ? `${p.id}: ${p.name}` : 'Choose a patient';
      }}
      MenuProps={{ PaperProps: { sx: { maxWidth: 520 } } }}
      sx={{
        // Phones have no room next to the tabs; Change Patient in the gear menu does the same there
        display: { xs: 'none', md: 'inline-flex' },
        mr: 2,
        minWidth: 200,
        color: 'white',
        fontSize: '0.9rem',
        '.MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.5)' },
        '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'white' },
        '.MuiSvgIcon-root': { color: 'white' },
      }}
    >
      {patients.map((p) => (
        <MenuItem key={p.id} value={p.id} sx={{ whiteSpace: 'normal' }}>
          <ListItemText
            primary={`${p.id}: ${p.name}`}
            secondary={p.description || p.dob}
          />
        </MenuItem>
      ))}
    </Select>
  );
};

PatientSwitcher.propTypes = propTypes;

const mapStateToProps = (state) => ({
  patientId: state.patientState.currentPatient.id,
  fhirServer: state.fhirServerState.currentFhirServer,
});

export default connect(mapStateToProps)(PatientSwitcher);
