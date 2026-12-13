import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import forIn from 'lodash/forIn';
import cx from 'classnames';
import FormControl from '@mui/material/FormControl';
import FormLabel from '@mui/material/FormLabel';
import InputLabel from '@mui/material/InputLabel';
import TextField from '@mui/material/TextField';
import MuiSelect from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import MuiButton from '@mui/material/Button';
import Alert from '@mui/material/Alert';
// import Checkbox from 'terra-form-checkbox';
import Select from 'react-select';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterMoment } from '@mui/x-date-pickers/AdapterMoment';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';

import deepEqual from 'fast-deep-equal';

import cdsExecution from '../../middleware/cds-execution';
import CardList, { outcomeOf } from '../CardList/card-list';
import PatientBanner from '../PatientBanner/patient-banner';
import styles from './prescribe.css';
import { createFhirResource } from '../../reducers/medication-reducers';
import { getServicesByHook, getCardsFromServices } from '../../reducers/helpers/services-filter';
import { showsTwoColumns } from '../../utils/two-columns';

import {
  storeUserMedInput, storeUserChosenMedication,
  storeMedDosageAmount, storeDispenseRequest, storeDate, toggleDate,
  takeSuggestion, checkOrder, orderSigned,
} from '../../actions/medication-sign-actions';
import { storeUserCondition } from '../../actions/medication-select-actions';

import * as types from '../../actions/action-types';

/**
 * Heartcare EHR: the order-sign context for the order on the form
 */
export const draftOrderContext = (state) => {
  const { fhirVersion } = state.fhirServerState;
  const resource = createFhirResource(
    fhirVersion,
    state.patientState.currentPatient.id,
    state.medicationState,
    state.patientState.currentPatient.conditionsResources,
  );
  return {
    draftOrders: {
      resourceType: 'Bundle',
      entry: [{ resource }],
    },
  };
};

// Heartcare EHR: nothing is sent while the order is typed. The Check order button sends it (order-sign).
cdsExecution.registerTriggerHandler('prescribe/order-sign', {
  needExplicitTrigger: types.CHECK_ORDER_BUTTON_PRESS,
  onSystemActions: () => { },
  onMessage: () => { },
  generateContext: draftOrderContext,
});

const URGENT = ['warning', 'critical'];

const FREQUENCY_LABEL = {
  daily: 'daily',
  bid: 'twice daily',
  tid: 'three times daily',
  qid: 'four times daily',
};

/**
 * Heartcare EHR: where the order stands. It can be signed once it was checked as it is now and
 * every warning or critical card was followed or dismissed.
 */
export const reviewOrder = (state) => {
  const urls = Object.keys(getServicesByHook('order-sign', state.cdsServicesState.configuredServices));
  const { exchanges = {}, pending = {}, cardOutcomes = {} } = state.serviceExchangeState;
  const med = state.medicationState;
  const hasMedication = Boolean(med.decisions.prescribable && med.medListPhase === 'done');
  const answered = urls.filter((url) => exchanges[url]);
  const checked = answered.length > 0;
  const isPending = urls.some((url) => pending[url]);
  const draft = checked ? draftOrderContext(state).draftOrders : null;
  const stale = checked && answered.some((url) => {
    const { request } = exchanges[url];
    return !deepEqual(request && request.context && request.context.draftOrders, draft);
  });
  const failed = answered.filter((url) => exchanges[url].responseStatus !== 200);
  const { cards } = getCardsFromServices(state, answered);
  const unhandled = cards.filter((c) => URGENT.includes(c.indicator) && !outcomeOf(c, cardOutcomes));
  const noService = urls.length === 0;
  const canSign = hasMedication && !isPending
    && (noService || (checked && !stale && unhandled.length === 0));
  return {
    urls, hasMedication, checked, isPending, stale, failed, cards, unhandled, noService, canSign,
  };
};

/**
 * One line telling the doctor what is left to do before signing
 */
export const orderStatus = (review) => {
  if (!review.hasMedication) {
    return { tone: 'muted', text: 'Choose a medication to start an order.' };
  }
  if (review.noService) {
    return { tone: 'muted', text: 'No CDS Service checks orders. You can sign the order.' };
  }
  if (review.isPending) {
    return { tone: 'muted', text: 'Checking the order\u2026' };
  }
  if (!review.checked) {
    return { tone: 'muted', text: 'Not checked yet. Press Check order to send it to the CDS Service.' };
  }
  if (review.stale) {
    return { tone: 'todo', text: 'The order changed. Check it again before signing.' };
  }
  const n = review.unhandled.length;
  if (n > 0) {
    return {
      tone: 'todo',
      text: `${n} ${n === 1 ? 'warning' : 'warnings'} to handle before signing: follow the suggestion or dismiss with a reason.`,
    };
  }
  if (review.failed.length) {
    return { tone: 'todo', text: 'The CDS Service could not check this order. You can still sign it.' };
  }
  if (review.cards.some((c) => URGENT.includes(c.indicator))) {
    return { tone: 'ok', text: 'All warnings handled. You can sign the order.' };
  }
  return { tone: 'ok', text: 'No warnings for this order. You can sign it.' };
};

const propTypes = {
  /**
     * Flag to determine if the CDS Developer Panel view is visible
     */
  isContextVisible: PropTypes.bool.isRequired,
  /**
     * Patient resource in context
     */
  patient: PropTypes.object,
  /**
     * Array of medications a user may choose from at a given moment
     */
  medications: PropTypes.arrayOf(PropTypes.object),
  /**
     * Hash detailing the dosage and frequency of the prescribed medicine
     */
  medicationInstructions: PropTypes.object,
  /**
     * Hash detailing the supply duration of the prescribed medicine
     */
  dispenseRequest: PropTypes.object,
  /**
     * Hash detailing the start/end dates of the prescribed medication
     */
  prescriptionDates: PropTypes.object,
  /**
     * Current user input value for the medication field
     */
  userInput: PropTypes.string,
  /**
     * Function for storing user input when the medication field changes
     */
  onMedicationChangeInput: PropTypes.func.isRequired,
  /**
     * Function to signal a chosen medication
     */
  chooseMedication: PropTypes.func.isRequired,
  /**
     * Function to signal a change in the dosage instructions (amount or frequency)
     */
  updateDosageInstructions: PropTypes.func.isRequired,
  /**
     * Function to signal a change in the dispense request (supplyDuration)
     */
  updateDispenseRequest: PropTypes.func.isRequired,
  /**
     * Function to signal a change in a date (start or end)
     */
  updateDate: PropTypes.func.isRequired,
  /**
     * Function to signal a change in the toggled status of the date (start or end)
     */
  toggleEnabledDate: PropTypes.func.isRequired,
  /**
     * Function to signal a chosen condition
     */
  chooseCondition: PropTypes.func.isRequired,
  /**
     * Where the order stands (see reviewOrder)
     */
  review: PropTypes.object.isRequired,
  /**
     * Outcomes recorded for cards (url -> uuid -> { outcome, reason })
     */
  cardOutcomes: PropTypes.object,
  /**
     * Send the order to the CDS Service (order-sign)
     */
  checkOrder: PropTypes.func.isRequired,
  /**
     * Record the order as signed and clear the form
     */
  orderSigned: PropTypes.func.isRequired,
  /**
     * Function callback to take a specific suggestion from a card
     */
  takeSuggestion: PropTypes.func.isRequired,
};

/**
 * Heartcare EHR: the prescribing screen (Rx View and Rx Sign merged). The order goes to the CDS Service
 * only when Check order is pressed. Its cards show as a compact list, and Sign order stays locked until
 * every warning or critical card has been followed or dismissed with a reason.
 */
export class Prescribe extends Component {
  constructor(props) {
    super(props);

    this.state = {
      /**
         * Coding display of the Condition chosen from a dropdown list for the patient
         */
      conditionDisplay: '',
      /**
         * Tracks the dosage amount chosen from the form field
         */
      dosageAmount: 1,
      /**
         * Tracks the dosage frequency chosen from the form field
         */
      dosageFrequency: 'daily',
      /**
         * Tracks the supply duration chosen from the form field
         */
      supplyDuration: 30,
      /**
         * Tracks the start date value and toggle of the prescription
         */
      startRange: {
        enabled: true,
        value: undefined,
      },
      /**
         * Tracks the end date value and toggle of the prescription
         */
      endRange: {
        enabled: true,
        value: undefined,
      },
      /**
         * Confirmation shown after the last signed order
         */
      signedMessage: '',
      /**
         * Window width, to put the cards in a column at the right on a wide page
         */
      windowWidth: window.innerWidth,
    };

    this.changeMedicationInput = this.changeMedicationInput.bind(this);
    this.selectCondition = this.selectCondition.bind(this);
    this.changeDosageAmount = this.changeDosageAmount.bind(this);
    this.changeDosageFrequency = this.changeDosageFrequency.bind(this);
    this.changeSupplyDuration = this.changeSupplyDuration.bind(this);
    this.selectStartDate = this.selectStartDate.bind(this);
    this.selectEndDate = this.selectEndDate.bind(this);
    this.toggleEnabledDate = this.toggleEnabledDate.bind(this);
    this.signOrder = this.signOrder.bind(this);
    this.checkOrder = this.checkOrder.bind(this);

  }

  /**
     * Update any incoming values that change for state
     */
  static getDerivedStateFromProps(nextProps, prevState) {
    const updates = {};
    let hasUpdates = false;

    if (nextProps.medicationInstructions.number !== prevState.dosageAmount) {
      updates.dosageAmount = nextProps.medicationInstructions.number;
      hasUpdates = true;
    }
    if (nextProps.medicationInstructions.frequency !== prevState.dosageFrequency) {
      updates.dosageFrequency = nextProps.medicationInstructions.frequency;
      hasUpdates = true;
    }
    if (nextProps.dispenseRequest.supplyDuration !== prevState.supplyDuration) {
      updates.supplyDuration = nextProps.dispenseRequest.supplyDuration;
      hasUpdates = true;
    }
    if (nextProps.prescriptionDates.start.value !== prevState.startRange.value) {
      updates.startRange = {
        value: nextProps.prescriptionDates.start.value,
      };
      hasUpdates = true;
    }
    if (nextProps.prescriptionDates.end.value !== prevState.endRange.value) {
      updates.endRange = {
        value: nextProps.prescriptionDates.end.value,
      };
      hasUpdates = true;
    }

    return hasUpdates ? updates : null;
  }

  changeMedicationInput(event) {
    // Heartcare EHR: the field shows the store's value and every keystroke goes straight to the store. A debounced
    // copy in local state was overwritten by the older store value while typing, so fast typing lost letters.
    const { value } = event.target;
    if (this.state.signedMessage) {
      this.setState({ signedMessage: '' });
    }
    this.props.onMedicationChangeInput(value);
  }

  // Note: A second parameter (selected value) is supplied automatically by the Terra onChange function for the Form Select component
  selectCondition(event) {
    this.props.chooseCondition(event.value);
    this.setState({ conditionDisplay: event.label });
  }

  // Note: Bound the dosage amount to a value between 1 and 5
  changeDosageAmount(event) {
    let transformedNumber = Number(event.target.value) || 1;
    if (transformedNumber > 5) { transformedNumber = 5; }
    if (transformedNumber < 1) { transformedNumber = 1; }
    this.setState({ dosageAmount: transformedNumber });
    this.props.updateDosageInstructions(transformedNumber, this.state.dosageFrequency);
  }

  // Note: A second parameter (selected value) is supplied automatically by the Terra onChange function for the Form Select component
  changeDosageFrequency(event, value) {
    this.setState({ dosageFrequency: value });
    this.props.updateDosageInstructions(this.state.dosageAmount, value);
  }

  changeSupplyDuration(event) {
    const value = Number(event.target.value);
    this.setState({ supplyDuration: value });
    this.props.updateDispenseRequest(value);
  }

  // Note: A second parameter (date value) is supplied automatically by the Terra onChange function for the DatePicker component
  selectStartDate(event, value) {
    const newStartRange = {
      enabled: this.state.startRange.enabled,
      value,
    };
    this.setState({
      startRange: newStartRange,
    });
    this.props.updateDate('start', newStartRange);
  }

  // Note: A second parameter (date value) is supplied automatically by the Terra onChange function for the DatePicker component
  selectEndDate(event, value) {
    const newEndRange = {
      enabled: this.state.endRange.enabled,
      value,
    };
    this.setState({
      endRange: newEndRange,
    });
    this.props.updateDate('end', newEndRange);
  }

  toggleEnabledDate(event, range) {
    this.setState({ [`${range}Range`]: event.target.value });
    this.props.toggleEnabledDate(range);
  }

  checkOrder() {
    this.setState({ signedMessage: '' });
    this.props.checkOrder();
  }

  signOrder() {
    const { review, cardOutcomes } = this.props;
    if (!review.canSign) {
      return;
    }
    const med = this.props.prescription;
    const { number, frequency } = this.props.medicationInstructions;
    const supply = this.props.dispenseRequest.supplyDuration;
    const overridden = review.cards
      .map((c) => ({ card: c, outcome: outcomeOf(c, cardOutcomes) }))
      .filter(({ outcome }) => outcome && outcome.outcome === 'overridden');
    let message = `Order signed: ${med ? med.name : 'medication'}, ${number} per dose, ${FREQUENCY_LABEL[frequency] || frequency}, ${supply} days supply.`;
    if (overridden.length) {
      message += ` Warnings dismissed: ${overridden.map(({ card, outcome }) => (
        outcome.reason ? `${card.summary} (${outcome.reason})` : card.summary
      )).join('; ')}.`;
    }
    this.setState({ signedMessage: message });
    this.props.orderSigned(review.urls);
  }

  componentDidMount() {
    window.addEventListener('resize', this.onResize);
  }

  componentWillUnmount() {
    window.removeEventListener('resize', this.onResize);
  }

  onResize = () => {
    this.setState({ windowWidth: window.innerWidth });
  };

  renderDecisionSupport(narrow) {
    const { review } = this.props;
    if (!review.checked) {
      return (
        <div className={styles.placeholder}>
          {review.isPending
            ? 'Checking the order\u2026'
            : 'No cards yet. The order goes to the CDS Service only when you press Check order.'}
        </div>
      );
    }
    let note = null;
    if (review.stale) {
      note = review.hasMedication
        ? 'The order changed after the last check. Press Check order again for current cards.'
        : 'The order has no medication now. These cards were for the previous order.';
    } else if (review.failed.length) {
      note = 'The CDS Service could not check this order. See the CDS Developer Panel for details.';
    }
    return (
      <div>
        {note && <div className={styles.note} role="status">{note}</div>}
        <div className={cx(review.stale && styles.stale)}>
          <CardList takeSuggestion={this.props.takeSuggestion} orderEntry narrow={narrow} />
        </div>
      </div>
    );
  }

  /**
    *   Create an array of key-value pair objects that React Select component understands
    *   given the Conditions present for the patient
    */
  createDropdownConditions() {
    const conditions = [];
    forIn(this.props.patient.conditionsResources, (c) => {
      const { code } = c.resource.code.coding[0];
      conditions.push({
        value: code,
        label: c.resource.code.text,
      });
    });
    return conditions;
  }

  render() {
    const isHalfView = this.props.isContextVisible ? styles['half-view'] : '';
    const medicationArray = this.props.medications;
    const { review } = this.props;
    const status = orderStatus(review);
    // Heartcare EHR: as on Patient View, a wide page has the order at the left and its cards at the right
    const twoColumns = showsTwoColumns(this.state.windowWidth, this.props.isContextVisible);
    const order = (
      <>
        <form onSubmit={(e) => e.preventDefault()}>
          <FormControl fullWidth margin="normal" className={styles['condition-select']}>
            <FormLabel>Treating</FormLabel>
            <Select
              placeholder={this.state.conditionDisplay}
              value={this.state.conditionDisplay}
              options={this.createDropdownConditions()}
              onChange={this.selectCondition}
            />
          </FormControl>
          <FormControl fullWidth margin="normal" className={styles['medication-field']}>
            <FormLabel>Medication</FormLabel>
            <TextField
              name="medication-input"
              value={this.props.userInput || ''}
              onChange={this.changeMedicationInput}
              fullWidth
            />
            <List>
              {medicationArray.map((med) => (
                <ListItemButton
                  key={med.id}
                  onClick={() => { this.props.chooseMedication(med); }}
                >
                  {med.name}
                </ListItemButton>
              ))}
            </List>
          </FormControl>
          <div className={styles['dose-instruction']}>
            <TextField
              id="dosage-amount"
              label="Number"
              type="number"
              value={this.state.dosageAmount}
              onChange={this.changeDosageAmount}
              name="dosage-amount"
              size="small"
              sx={{ mr: 2 }}
            />
            <FormControl size="small" sx={{ minWidth: 200, mr: 2 }}>
              <InputLabel id="dosage-frequency-label">Frequency</InputLabel>
              <MuiSelect
                labelId="dosage-frequency-label"
                id="dosage-frequency"
                name="dosage-frequency"
                label="Frequency"
                onChange={(e) => this.changeDosageFrequency(e, e.target.value)}
                value={this.state.dosageFrequency}
              >
                <MenuItem value="daily">daily</MenuItem>
                <MenuItem value="bid">twice daily</MenuItem>
                <MenuItem value="tid">three times daily</MenuItem>
                <MenuItem value="qid">four times daily</MenuItem>
              </MuiSelect>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel id="supply-duration-label">Supply Duration</InputLabel>
              <MuiSelect
                labelId="supply-duration-label"
                id="supply-duration"
                name="supply-duration"
                label="Supply Duration"
                onChange={this.changeSupplyDuration}
                value={this.state.supplyDuration}
              >
                <MenuItem value={7}>7 days</MenuItem>
                <MenuItem value={14}>14 days</MenuItem>
                <MenuItem value={30}>30 days</MenuItem>
                <MenuItem value={60}>60 days</MenuItem>
                <MenuItem value={90}>90 days</MenuItem>
              </MuiSelect>
            </FormControl>
          </div>
          <div className={styles['dosage-timing']}>
            <LocalizationProvider dateAdapter={AdapterMoment}>
              <FormControl sx={{ mr: 2 }}>
                <DatePicker
                  label="Start Date"
                  value={this.state.startRange.value || null}
                  onChange={(newValue) => this.selectStartDate(null, newValue)}
                  slotProps={{ textField: { size: 'small' } }}
                />
              </FormControl>
              <FormControl>
                <DatePicker
                  label="End Date"
                  value={this.state.endRange.value || null}
                  onChange={(newValue) => this.selectEndDate(null, newValue)}
                  slotProps={{ textField: { size: 'small' } }}
                />
              </FormControl>
            </LocalizationProvider>
          </div>
        </form>
        <div className={styles['order-actions']}>
          <MuiButton
            variant="outlined"
            size="large"
            onClick={this.checkOrder}
            disabled={!review.hasMedication || review.isPending}
          >
            {review.isPending ? 'Checking\u2026' : 'Check order'}
          </MuiButton>
          <MuiButton
            variant="contained"
            size="large"
            onClick={this.signOrder}
            disabled={!review.canSign}
          >
            Sign order
          </MuiButton>
          <span className={cx(styles.status, styles[`status-${status.tone}`])} role="status">{status.text}</span>
        </div>
        {this.state.signedMessage && (
          <Alert severity="success" onClose={() => this.setState({ signedMessage: '' })} sx={{ mb: 2 }}>
            {this.state.signedMessage}
          </Alert>
        )}
      </>
    );
    const decisionSupport = (
      <section aria-label="Decision support">
        <h2 className={styles['cards-title']}>Decision support</h2>
        {this.renderDecisionSupport(twoColumns)}
      </section>
    );

    return (
      <div className={cx(styles.prescribe, isHalfView)}>
        <h1 className={styles['view-title']}>Prescribe</h1>
        <PatientBanner />
        {twoColumns ? (
          <div className={styles['two-columns']}>
            <div>{order}</div>
            <div className={styles['cds-column']}>{decisionSupport}</div>
          </div>
        ) : (
          <>
            {order}
            {decisionSupport}
          </>
        )}
      </div>
    );
  }
}

Prescribe.propTypes = propTypes;

const mapStateToProps = (state) => ({
  isContextVisible: state.hookState.isContextVisible,
  patient: state.patientState.currentPatient,
  medications: state.medicationState.filteredPrescribables || [],
  prescription: state.medicationState.decisions.prescribable,
  medicationInstructions: state.medicationState.medicationInstructions,
  dispenseRequest: state.medicationState.dispenseRequest,
  prescriptionDates: state.medicationState.prescriptionDates,
  userInput: state.medicationState.userInput,
  review: reviewOrder(state),
  cardOutcomes: state.serviceExchangeState.cardOutcomes || {},
});

const mapDispatchToProps = (dispatch) => (
  {
    onMedicationChangeInput: (input) => {
      dispatch(storeUserMedInput(input));
    },
    chooseMedication: (medication) => {
      dispatch(storeUserChosenMedication(medication));
    },
    updateDosageInstructions: (amount, frequency) => {
      dispatch(storeMedDosageAmount(amount, frequency));
    },
    updateDispenseRequest: (supplyDuration) => {
      dispatch(storeDispenseRequest(supplyDuration));
    },
    updateDate: (range, date) => {
      dispatch(storeDate(range, date));
    },
    toggleEnabledDate: (range) => {
      dispatch(toggleDate(range));
    },
    chooseCondition: (condition) => {
      dispatch(storeUserCondition(condition));
    },
    checkOrder: () => {
      dispatch(checkOrder());
    },
    orderSigned: (serviceUrls) => {
      dispatch(orderSigned(serviceUrls));
    },
    takeSuggestion: (suggestion) => {
      dispatch(takeSuggestion(suggestion));
    },
  }
);

export default connect(mapStateToProps, mapDispatchToProps)(Prescribe);
