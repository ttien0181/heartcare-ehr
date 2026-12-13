import * as types from './action-types';

/**
 * Stores the entire CDS service exchange between Sandbox and the service endpoint from the request to response in the Redux store
 *
 * @param {*} url - String CDS service endpoint
 * @param {*} request - Object representing the request sent to the CDS service endpoint
 * @param {*} response - Object (if any) representing the response sent to the Sandbox from the CDS service
 * @param {*} responseStatus - Number representing the response status
 */
export function storeExchange(
  url,
  request,
  response,
  responseStatus,
  exchangeRound = 0,
) {
  return {
    type: types.STORE_SERVICE_EXCHANGE,
    url,
    request,
    response,
    responseStatus,
    exchangeRound,
  };
}

export function storeLaunchContext({ url, appContext, remappedUrl }) {
  return {
    type: types.STORE_LAUNCH_LINK,
    url,
    appContext,
    remappedUrl,
  };
}

export function dismissCard({ serviceUrl, cardUUID }) {
  return {
    type: types.DISMISS_CARD,
    serviceUrl,
    cardUUID,
  };
}

/**
 * Heartcare EHR: remember what the user did with a card (accepted a suggestion, or overrode it)
 * @param {*} outcome - { serviceUrl, cardUUID, outcome: 'accepted' | 'overridden', reason: display text or '' }
 */
export function recordCardOutcome({
  serviceUrl, cardUUID, outcome, reason = '',
}) {
  return {
    type: types.RECORD_CARD_OUTCOME,
    serviceUrl,
    cardUUID,
    outcome,
    reason,
  };
}

let feedbackCounter = 0;

/**
 * Heartcare EHR: the user accepted or dismissed a card. The card is marked at once; the feedback for the CDS Service
 * waits behind an Undo notice (see middleware/card-feedback.js).
 * @param {*} item - { serviceUrl, cardUUID, outcome, reason, feedback, message, restoreDraft }
 */
export function queueCardFeedback(item) {
  feedbackCounter += 1;
  return {
    type: types.QUEUE_CARD_FEEDBACK,
    item: { ...item, id: feedbackCounter },
  };
}

/** Send the waiting feedback now (the notice timed out or was closed) */
export function commitCardFeedback(id) {
  return { type: types.COMMIT_CARD_FEEDBACK, id };
}

/** Take back the last accept or dismiss: nothing is sent, the card and the order are as before */
export function undoCardFeedback(id) {
  return { type: types.UNDO_CARD_FEEDBACK, id };
}

export const createExchangeRound = (
  exchangeRound,
  currentScreen,
  triggerPoint,
) => ({
  type: types.CREATE_EXCHANGE_ROUND,
  id: exchangeRound,
  screen: currentScreen,
  triggerPoint,
});

/**
 * Stores the selected service to display a CDS service exchange for (the dropdown on the CDS Developer Panel)
 *
 * @param {*} service - String CDS service endpoint to display the request/response for
 */
export function selectService(service) {
  return {
    type: types.SELECT_SERVICE_CONTEXT,
    service,
  };
}

export function markServiceExchangePending(url) {
  return { type: types.SERVICE_EXCHANGE_PENDING, url };
}

export function markServiceExchangeDone(url) {
  return { type: types.SERVICE_EXCHANGE_DONE, url };
}
