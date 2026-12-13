import * as types from '../actions/action-types';

const initialState = {
  selectedService: '',
  exchanges: {},
  launchLinks: {},
  hiddenCards: {},
  // Heartcare EHR: url -> card uuid -> { outcome, reason }, for cards the user accepted or overrode
  cardOutcomes: {},
  // Heartcare EHR: the one accept or dismiss whose feedback waits behind the Undo notice
  pendingFeedback: null,
  // Map of url -> true while a CDS POST is in flight. Cleared on completion.
  pending: {},
};

const serviceExchangeReducers = (state = initialState, action) => {
  if (action.type) {
    switch (action.type) {
      // Successful call to CDS Service, store the data request and response in-app
      case types.STORE_SERVICE_EXCHANGE: {
        if (action.url && action.request && action.response) {
          return {
            ...state,
            exchanges: {
              ...state.exchanges,
              [action.url]: {
                request: action.request,
                response: action.response,
                responseStatus: action.responseStatus,
                exchangeRound: action.exchangeRound,
              },
            },
            hiddenCards: {
              ...state.hiddenCards,
              [action.url]: [],
            },
            cardOutcomes: {
              ...state.cardOutcomes,
              [action.url]: {},
            },
          };
        }
        break;
      }

      case types.RECORD_CARD_OUTCOME: {
        if (!action.serviceUrl || !action.cardUUID) {
          break;
        }
        return {
          ...state,
          cardOutcomes: {
            ...state.cardOutcomes,
            [action.serviceUrl]: {
              ...((state.cardOutcomes || {})[action.serviceUrl] || {}),
              [action.cardUUID]: { outcome: action.outcome, reason: action.reason || '' },
            },
          },
        };
      }

      case types.QUEUE_CARD_FEEDBACK: {
        const { item } = action;
        if (!item || !item.serviceUrl || !item.cardUUID) {
          break;
        }
        return {
          ...state,
          pendingFeedback: item,
          cardOutcomes: {
            ...state.cardOutcomes,
            [item.serviceUrl]: {
              ...((state.cardOutcomes || {})[item.serviceUrl] || {}),
              [item.cardUUID]: { outcome: item.outcome, reason: item.reason || '' },
            },
          },
        };
      }

      case types.CARD_FEEDBACK_SENT: {
        if (state.pendingFeedback && state.pendingFeedback.id === action.id) {
          return { ...state, pendingFeedback: null };
        }
        break;
      }

      case types.UNDO_CARD_FEEDBACK: {
        const { pending } = action;
        if (!pending) {
          break;
        }
        const forService = { ...((state.cardOutcomes || {})[pending.serviceUrl] || {}) };
        delete forService[pending.cardUUID];
        return {
          ...state,
          pendingFeedback: null,
          cardOutcomes: { ...state.cardOutcomes, [pending.serviceUrl]: forService },
        };
      }

      // The order was signed: its cards are done with
      case types.ORDER_SIGNED: {
        const exchanges = { ...state.exchanges };
        const hiddenCards = { ...state.hiddenCards };
        const cardOutcomes = { ...state.cardOutcomes };
        (action.serviceUrls || []).forEach((url) => {
          delete exchanges[url];
          delete hiddenCards[url];
          delete cardOutcomes[url];
        });
        return {
          ...state, exchanges, hiddenCards, cardOutcomes,
        };
      }

      case types.SERVICE_EXCHANGE_PENDING: {
        if (!action.url) {
          break;
        }
        return {
          ...state,
          pending: { ...state.pending, [action.url]: true },
        };
      }

      case types.SERVICE_EXCHANGE_DONE: {
        if (!action.url || !state.pending[action.url]) {
          break;
        }
        const nextPending = { ...state.pending };
        delete nextPending[action.url];
        return { ...state, pending: nextPending };
      }

      case types.STORE_LAUNCH_LINK: {
        return {
          ...state,
          launchLinks: {
            ...state.launchLinks,
            [action.url]: {
              ...(state.launchLinks[action.url] || {}),
              [action.appContext || 'default']: action.remappedUrl,
            },
          },
        };
      }

      // Select a CDS Service to display exchange context for
      case types.SELECT_SERVICE_CONTEXT: {
        if (action.service && state.selectedService !== action.service) {
          return { ...state, selectedService: action.service };
        }
        break;
      }

      // Dismiss a card from the current view
      case types.DISMISS_CARD: {
        return {
          ...state,
          hiddenCards: {
            ...state.hiddenCards,
            [action.serviceUrl]: [
              ...(state.hiddenCards[action.serviceUrl] || []),
              action.cardUUID,
            ],
          },
        };
      }

      // Remove any CDS Service exchanges from the store
      case types.RESET_SERVICES: {
        return {
          ...state,
          selectedService: '',
          exchanges: {},
          hiddenCards: {},
          cardOutcomes: {},
          pending: {},
        };
      }

      // If the selected service in the CDS developer panel is toggled under the Configure CDS Services modal, then clear that selected service
      case types.TOGGLE_SERVICE: {
        return { ...state, selectedService: state.selectedService === action.service ? '' : state.selectedService };
      }

      // Delete any CDS service exchanges if a service is deleted from the Configure CDS Services modal
      case types.DELETE_SERVICE: {
        if (state.exchanges[action.service]) {
          const exchangesCopy = JSON.parse(JSON.stringify(state.exchanges));
          delete exchangesCopy[action.service];

          const hiddenCardsCopy = JSON.parse(JSON.stringify(state.hiddenCards));
          delete hiddenCardsCopy[action.service];
          return {
            ...state,
            exchanges: exchangesCopy,
            selectedService: state.selectedService === action.service ? '' : state.selectedService,
            hiddenCards: hiddenCardsCopy,
          };
        }
        break;
      }
      // Clear the selected service to display request/response for when the view changes
      case types.SET_HOOK: {
        return { ...state, selectedService: '' };
      }

      // Clear all card exchanges when a new patient is selected
      case types.GET_PATIENT_SUCCESS: {
        return {
          ...state,
          selectedService: '',
          exchanges: {},
          hiddenCards: {},
          cardOutcomes: {},
          pending: {},
        };
      }

      default: {
        return state;
      }
    }
  }
  return state;
};

export default serviceExchangeReducers;
