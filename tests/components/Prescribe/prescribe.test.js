import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';

jest.mock('../../../src/retrieve-data-helpers/service-exchange', () => jest.fn());

import {
  Prescribe, reviewOrder, orderStatus, draftOrderContext,
} from '../../../src/components/Prescribe/prescribe';

const theme = createTheme();
const url = 'https://cds.example/cds-services/heartcare-order-sign';

const warningCard = {
  uuid: 'w1', indicator: 'warning', summary: 'Cân nhắc ngưng Ibuprofen (NSAID)',
  overrideReasons: [{ code: 'stable', display: 'Bệnh nhân đã dùng ổn định' }],
};
const infoCard = { uuid: 'i1', indicator: 'info', summary: 'Trước khi kê, chỉ định kali' };

function baseState() {
  return {
    fhirServerState: { fhirVersion: '4.0.1' },
    patientState: { currentPatient: { id: 'hf-01', name: 'An Nguyen', conditionsResources: [] } },
    cdsServicesState: { configuredServices: { [url]: { hook: 'order-sign', enabled: true } } },
    hookState: { currentHook: 'order-sign', isContextVisible: false },
    serviceExchangeState: {
      exchanges: {}, hiddenCards: {}, cardOutcomes: {}, pending: {}, launchLinks: {},
    },
    medicationState: {
      medListPhase: 'done',
      decisions: { prescribable: { id: '197803', name: 'Ibuprofen 400 MG Oral Tablet' } },
      medicationInstructions: { number: 1, frequency: 'tid' },
      dispenseRequest: { supplyDuration: 30 },
      prescriptionDates: { start: { enabled: true }, end: { enabled: true } },
      selectedConditionCode: '',
      filteredPrescribables: [],
      userInput: 'Ibuprofen',
    },
  };
}

function checked(state, cards) {
  const draftOrders = draftOrderContext(state).draftOrders;
  state.serviceExchangeState.exchanges[url] = {
    request: { context: { patientId: 'hf-01', draftOrders } },
    response: { cards },
    responseStatus: 200,
  };
  state.serviceExchangeState.hiddenCards[url] = [];
  return state;
}

describe('reviewOrder', () => {
  it('cannot sign before the order is checked', () => {
    const review = reviewOrder(baseState());
    expect(review.checked).toBe(false);
    expect(review.canSign).toBe(false);
    expect(orderStatus(review).text).toMatch(/Press Check order/);
  });

  it('locks signing while a warning card is not handled; info cards do not lock', () => {
    const review = reviewOrder(checked(baseState(), [warningCard, infoCard]));
    expect(review.unhandled.map((c) => c.uuid)).toEqual(['w1']);
    expect(review.canSign).toBe(false);
    expect(orderStatus(review).text).toMatch(/^1 warning to handle/);
  });

  it('unlocks signing once the warning is dismissed with a reason', () => {
    const state = checked(baseState(), [warningCard, infoCard]);
    state.serviceExchangeState.cardOutcomes[url] = { w1: { outcome: 'overridden', reason: 'Bệnh nhân đã dùng ổn định' } };
    const review = reviewOrder(state);
    expect(review.canSign).toBe(true);
    expect(orderStatus(review).text).toMatch(/All warnings handled/);
  });

  it('asks for a new check when the order changes after the check', () => {
    const state = checked(baseState(), [infoCard]);
    state.medicationState.medicationInstructions = { number: 2, frequency: 'tid' };
    const review = reviewOrder(state);
    expect(review.stale).toBe(true);
    expect(review.canSign).toBe(false);
  });

  it('lets the order be signed when the CDS Service could not answer', () => {
    const state = checked(baseState(), []);
    state.serviceExchangeState.exchanges[url].responseStatus = undefined;
    state.serviceExchangeState.exchanges[url].response = 'Could not get a response';
    const review = reviewOrder(state);
    expect(review.canSign).toBe(true);
    expect(orderStatus(review).text).toMatch(/could not check/);
  });
});

describe('Prescribe component', () => {
  function renderPrescribe(state, props = {}) {
    const store = configureStore([])(state);
    const handlers = {
      onMedicationChangeInput: jest.fn(),
      chooseMedication: jest.fn(),
      chooseCondition: jest.fn(),
      updateDosageInstructions: jest.fn(),
      updateDispenseRequest: jest.fn(),
      updateDate: jest.fn(),
      toggleEnabledDate: jest.fn(),
      takeSuggestion: jest.fn(),
      checkOrder: jest.fn(),
      orderSigned: jest.fn(),
    };
    const m = state.medicationState;
    render(
      <Provider store={store}>
        <ThemeProvider theme={theme}>
          <Prescribe
            isContextVisible={false}
            patient={state.patientState.currentPatient}
            medications={[]}
            prescription={m.decisions.prescribable}
            medicationInstructions={m.medicationInstructions}
            dispenseRequest={m.dispenseRequest}
            prescriptionDates={m.prescriptionDates}
            userInput={m.userInput}
            review={reviewOrder(state)}
            cardOutcomes={state.serviceExchangeState.cardOutcomes}
            {...handlers}
            {...props}
          />
        </ThemeProvider>
      </Provider>,
    );
    return handlers;
  }

  it('shows no cards before Check order and sends the order when it is pressed', () => {
    const handlers = renderPrescribe(baseState());
    expect(screen.getByText(/No cards yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign order' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Check order' }));
    expect(handlers.checkOrder).toHaveBeenCalled();
  });

  it('sends every keystroke of the medication field to the store and shows the store value', () => {
    const state = baseState();
    state.medicationState.userInput = 'ibu';
    const handlers = renderPrescribe(state);
    const input = document.querySelector('input[name="medication-input"]');
    expect(input.value).toBe('ibu');
    fireEvent.change(input, { target: { value: 'ibup' } });
    fireEvent.change(input, { target: { value: 'ibupr' } });
    expect(handlers.onMedicationChangeInput.mock.calls.map((c) => c[0])).toEqual(['ibup', 'ibupr']);
  });

  it('signs the order once the warning was handled and names the dismissed warning', () => {
    const state = checked(baseState(), [warningCard]);
    state.serviceExchangeState.cardOutcomes[url] = { w1: { outcome: 'overridden', reason: 'Bệnh nhân đã dùng ổn định' } };
    const handlers = renderPrescribe(state);
    const sign = screen.getByRole('button', { name: 'Sign order' });
    expect(sign).not.toBeDisabled();
    fireEvent.click(sign);
    expect(handlers.orderSigned).toHaveBeenCalledWith([url]);
    expect(screen.getByText(/Order signed: Ibuprofen 400 MG Oral Tablet/)).toHaveTextContent('Bệnh nhân đã dùng ổn định');
  });

  describe('layout', () => {
    const realWidth = window.innerWidth;
    const setWidth = (w) => { window.innerWidth = w; };
    afterEach(() => setWidth(realWidth));
    const cardsColumn = () => screen.getByRole('region', { name: 'Decision support' }).closest('.cds-column');

    it('puts Decision support in a column at the right on a wide page', () => {
      setWidth(1400);
      renderPrescribe(baseState());
      expect(cardsColumn()).not.toBeNull();
      expect(cardsColumn()).not.toContainElement(screen.getByRole('button', { name: 'Check order' }));
    });

    it('keeps one column on a narrower page', () => {
      setWidth(1000);
      renderPrescribe(baseState());
      expect(cardsColumn()).toBeNull();
    });

    it('keeps one column with the CDS Developer Panel open', () => {
      setWidth(1400);
      renderPrescribe(baseState(), { isContextVisible: true });
      expect(cardsColumn()).toBeNull();
    });
  });
});
