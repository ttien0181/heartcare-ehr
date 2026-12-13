import * as types from '../actions/action-types';
import sendFeedback from '../retrieve-data-helpers/card-feedback';

// Heartcare EHR: these actions send the waiting feedback first. The cards it is about are replaced or left behind
// (a new check, another tab or patient, a signed order), or another card was just handled.
const SEND_BEFORE = new Set([
  types.QUEUE_CARD_FEEDBACK,
  types.ORDER_SIGNED,
  types.CHECK_ORDER_BUTTON_PRESS,
  types.SET_HOOK,
  types.GET_PATIENT_SUCCESS,
  types.RESET_SERVICES,
  types.EXPLICIT_HOOK_TRIGGER,
]);

/**
 * One card's feedback waits at a time, behind the Undo notice. It is sent when the notice times out or is closed,
 * or before any action in SEND_BEFORE. Undo drops it without sending.
 */
const cardFeedbackMiddleware = (store) => (next) => (action) => {
  const pending = store.getState().serviceExchangeState.pendingFeedback;

  if (action.type === types.COMMIT_CARD_FEEDBACK) {
    if (pending && pending.id === action.id) {
      sendFeedback(pending.serviceUrl, pending.feedback, { keepalive: Boolean(action.keepalive) });
      next({ type: types.CARD_FEEDBACK_SENT, id: pending.id });
    }
    return undefined;
  }

  if (action.type === types.UNDO_CARD_FEEDBACK) {
    if (!pending || pending.id !== action.id) {
      return undefined;
    }
    return next({ ...action, pending });
  }

  if (pending && SEND_BEFORE.has(action.type)) {
    sendFeedback(pending.serviceUrl, pending.feedback);
    next({ type: types.CARD_FEEDBACK_SENT, id: pending.id });
  }
  return next(action);
};

export default cardFeedbackMiddleware;
