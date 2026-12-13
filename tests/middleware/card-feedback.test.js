import { createStore, applyMiddleware, combineReducers } from 'redux';

jest.mock('../../src/retrieve-data-helpers/card-feedback', () => jest.fn());

import sendFeedback from '../../src/retrieve-data-helpers/card-feedback';
import cardFeedback from '../../src/middleware/card-feedback';
import serviceExchangeState from '../../src/reducers/service-exchange-reducers';
import * as types from '../../src/actions/action-types';
import { queueCardFeedback, commitCardFeedback, undoCardFeedback } from '../../src/actions/service-exchange-actions';

const url = 'https://cds.example/cds-services/x';
const item = (uuid, outcome = 'overridden') => ({
  serviceUrl: url, cardUUID: uuid, outcome, reason: 'r', feedback: { card: uuid, outcome }, message: 'm',
});

describe('card feedback behind the Undo notice', () => {
  let store;
  beforeEach(() => {
    sendFeedback.mockClear();
    store = createStore(combineReducers({ serviceExchangeState }), applyMiddleware(cardFeedback));
  });
  const outcomes = () => store.getState().serviceExchangeState.cardOutcomes[url] || {};
  const pending = () => store.getState().serviceExchangeState.pendingFeedback;

  it('marks the card at once and sends nothing until the notice ends', () => {
    store.dispatch(queueCardFeedback(item('c1')));
    expect(outcomes().c1.outcome).toBe('overridden');
    expect(sendFeedback).not.toHaveBeenCalled();
    store.dispatch(commitCardFeedback(pending().id));
    expect(sendFeedback).toHaveBeenCalledWith(url, { card: 'c1', outcome: 'overridden' }, { keepalive: false });
    expect(pending()).toBeNull();
    expect(outcomes().c1.outcome).toBe('overridden');
  });

  it('Undo drops the feedback and the mark', () => {
    store.dispatch(queueCardFeedback(item('c1')));
    store.dispatch(undoCardFeedback(pending().id));
    expect(sendFeedback).not.toHaveBeenCalled();
    expect(outcomes().c1).toBeUndefined();
    expect(pending()).toBeNull();
  });

  it('handling a second card sends the first one; Undo then only takes back the second', () => {
    store.dispatch(queueCardFeedback(item('c1')));
    store.dispatch(queueCardFeedback(item('c2', 'accepted')));
    expect(sendFeedback).toHaveBeenCalledTimes(1);
    expect(sendFeedback.mock.calls[0][1].card).toBe('c1');
    store.dispatch(undoCardFeedback(pending().id));
    expect(outcomes().c1.outcome).toBe('overridden');
    expect(outcomes().c2).toBeUndefined();
  });

  it('a late timer for an older notice does nothing', () => {
    store.dispatch(queueCardFeedback(item('c1')));
    const first = pending().id;
    store.dispatch(queueCardFeedback(item('c2')));
    sendFeedback.mockClear();
    store.dispatch(commitCardFeedback(first));
    expect(sendFeedback).not.toHaveBeenCalled();
    expect(pending().cardUUID).toBe('c2');
  });

  it.each([types.ORDER_SIGNED, types.SET_HOOK, types.CHECK_ORDER_BUTTON_PRESS])('sends what waits before %s', (type) => {
    store.dispatch(queueCardFeedback(item('c1')));
    store.dispatch({ type, serviceUrls: [], hook: 'patient-view', screen: 'patient-view' });
    expect(sendFeedback).toHaveBeenCalledTimes(1);
    expect(pending()).toBeNull();
  });
});
