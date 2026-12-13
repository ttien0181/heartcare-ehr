import React, { Component } from 'react';
import { connect } from 'react-redux';
import PropTypes from 'prop-types';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import cx from 'classnames';

import Typography from '@mui/material/Typography';
import MuiButton from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import LinearProgress from '@mui/material/LinearProgress';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';

import styles from './card-list.css';
import {
  getServicesByHook,
  getCardsFromServices,
} from '../../reducers/helpers/services-filter';

import store from '../../store/store';
import { queueCardFeedback } from '../../actions/service-exchange-actions';
import { removesDraftOrder, draftSnapshot } from '../../reducers/medication-reducers';

const propTypes = {
  /**
   * A boolean to determine if the context of this component is under the Demo Card feature of the Sandbox, or in the actual
   * hook views that render cards themselves. This flag is necessary to make links and suggestions unactionable in the Card Demo view.
   */
  isDemoCard: PropTypes.bool,
  /**
   * Function callback to take a specific suggestion from a card
   */
  takeSuggestion: PropTypes.func.isRequired,
  /**
   * JSON response from a CDS service containing potential cards to display
   */
  cardResponses: PropTypes.object,
  /**
   * Function callback when an app is launched via a SMART link.
   */
  onAppLaunch: PropTypes.func,
  /**
   * JSON structure allowing mapping Card links to URLs with SMART launch contexts.
   */
  launchLinks: PropTypes.object,
  /**
   * True when a configured service that advertised the OPTIONAL
   * "potentiallyLongRunning" discovery indicator is currently awaiting a
   * response.
   */
  awaitingLongRunning: PropTypes.bool,
  /**
   * Heartcare EHR: what the user already did with each card (url -> uuid -> { outcome, reason })
   */
  cardOutcomes: PropTypes.object,
  /**
   * Heartcare EHR: the list is on the order entry screen (Prescribe). There a suggestion that takes the drug being
   * ordered out of the order really does so (and Undo puts it back); elsewhere suggestions only record the choice.
   */
  orderEntry: PropTypes.bool,
  /**
   * Heartcare EHR: the list sits in a narrow column; the open card uses the whole width
   */
  narrow: PropTypes.bool,
};

// Heartcare EHR: cards are shown as one compact row each; a row opens to show the full card
const INDICATOR_ORDER = {
  info: 0,
  warning: 1,
  critical: 2,
  error: 3,
};
const INDICATOR_LABEL = {
  info: 'Info',
  warning: 'Warning',
  critical: 'Critical',
  error: 'Error',
};

/**
 * A card summary cut to fit in the Undo notice
 */
const shorten = (text, max = 70) => {
  const t = String(text || '');
  return t.length > max ? `${t.slice(0, max - 1)}\u2026` : t;
};

/**
 * A stable key for a card row, also when the service sent no uuid
 */
export const cardKey = (card, index) => `${card.serviceUrl || ''}#${card.uuid || index}`;

/**
 * Outcome recorded for a card, if any
 */
export const outcomeOf = (card, cardOutcomes) => (
  card.uuid && cardOutcomes && cardOutcomes[card.serviceUrl]
    ? cardOutcomes[card.serviceUrl][card.uuid]
    : undefined
);

/**
 * Cards sorted with the most urgent first, as the list shows them
 */
export const sortCards = (cards) => [...cards]
  .sort((a, b) => (INDICATOR_ORDER[b.indicator] || 0) - (INDICATOR_ORDER[a.indicator] || 0));

/**
 * Component that displays a list of cards (if any) on the UI, usually given some CDS service response of
 * JSON data.
 */
export class CardList extends Component {
  constructor(props) {
    super(props);
    this.state = {
      dismissMenuAnchor: null,
      currentCardId: null,
      // Key of the open row. undefined: open the first unhandled warning or critical card.
      openKey: undefined,
      // Cards the state above refers to; a new set of cards resets which row is open
      cardsSignature: '',
    };
    this.launchLink = this.launchLink.bind(this);
    this.launchSource = this.launchSource.bind(this);
    this.renderSource = this.renderSource.bind(this);
    this.handleDismissMenuOpen = this.handleDismissMenuOpen.bind(this);
    this.handleDismissMenuClose = this.handleDismissMenuClose.bind(this);
  }

  static getDerivedStateFromProps(props, state) {
    const cards = (props.cardResponses && props.cardResponses.cards) || [];
    const signature = cards.map((c, i) => cardKey(c, i)).join('|');
    if (signature !== state.cardsSignature) {
      return { cardsSignature: signature, openKey: undefined };
    }
    return null;
  }

  toggleRow(key, isOpen) {
    this.setState({ openKey: isOpen ? null : key });
  }

  handleDismissMenuOpen(event, cardId) {
    this.setState({ dismissMenuAnchor: event.currentTarget, currentCardId: cardId });
  }

  handleDismissMenuClose() {
    this.setState({ dismissMenuAnchor: null, currentCardId: null });
  }

  /**
   * Heartcare EHR: accept a card's suggestion. The card is marked as accepted at once; the feedback to the CDS
   * Service waits 10 seconds behind an Undo notice (FeedbackToast). Only on Prescribe, and only a suggestion that
   * takes the ordered drug out of the order, changes anything in the EHR; Undo then puts the drug back.
   * @param {*} suggestion - CDS service-defined suggestion to take based on CDS Hooks specification
   * @param {*} card - The card holding the suggestion (uuid, summary, serviceUrl)
   */
  takeSuggestion(suggestion, card) {
    if (this.props.isDemoCard) {
      return;
    }
    if (!suggestion.label) {
      console.error('There was no label on this suggestion', suggestion);
      return;
    }
    const removes = this.props.orderEntry && removesDraftOrder(suggestion);
    const medication = store.getState().medicationState;
    const ordered = removes && medication && medication.decisions && medication.decisions.prescribable;
    if (card.uuid) {
      const feedback = {
        card: card.uuid,
        outcome: 'accepted',
        outcomeTimestamp: new Date().toISOString(),
      };
      if (suggestion.uuid) {
        feedback.acceptedSuggestions = [{ id: suggestion.uuid }];
      }
      store.dispatch(queueCardFeedback({
        serviceUrl: card.serviceUrl,
        cardUUID: card.uuid,
        outcome: 'accepted',
        reason: '',
        feedback,
        message: ordered
          ? `Removed ${ordered.name} from the order.`
          : `Accepted "${shorten(card.summary)}". Demo only: the chart and the order are not changed.`,
        restoreDraft: ordered ? draftSnapshot(medication) : null,
      }));
    }
    this.props.takeSuggestion(suggestion);
  }

  /**
   * Heartcare EHR: dismiss a card, with an override reason if one was chosen. The card stays in the list, marked as
   * dismissed; the feedback waits 10 seconds behind an Undo notice.
   */
  dismissCard(card, reason) {
    if (this.props.isDemoCard || !card.uuid) {
      return;
    }
    const feedback = {
      card: card.uuid,
      outcome: 'overridden',
      outcomeTimestamp: new Date().toISOString(),
    };
    if (reason && reason.code) {
      feedback.overrideReason = { reason: { code: reason.code } };
      if (reason.system) {
        feedback.overrideReason.reason.system = reason.system;
      }
    }
    const display = (reason && reason.display) || '';
    store.dispatch(queueCardFeedback({
      serviceUrl: card.serviceUrl,
      cardUUID: card.uuid,
      outcome: 'overridden',
      reason: display,
      feedback,
      message: `Dismissed "${shorten(card.summary)}"${display ? ` (${display})` : ''}.`,
      restoreDraft: null,
    }));
  }

  /**
   * Prevent the source link from opening in the same tab
   * @param {*} e - Event emitted when source link is clicked
   */
  launchSource(e) {
    e.preventDefault();
  }

  /**
   * Remap a link if needed, to embed a SMART launch parameter
   * @param {*} link - Link object that contains the URL and any error state to catch
   */
  remapUrl(link) {
    const { type } = link;
    let { url, appContext } = link;
    appContext = appContext || 'default';

    const links = this.props.launchLinks;

    if (type === 'smart') {
      if (links && links[url] && links[url][appContext]) {
        url = links[url][appContext];
      } else {
        url = null;
      }
    }

    return url;
  }

  /**
   * Open the absolute or SMART link in a new tab and display an error if a SMART link does not have
   * appropriate launch context if used against a secured FHIR endpoint.
   * @param {*} e - Event emitted when link is clicked
   * @param {*} link - Link object that contains the URL and any error state to catch
   */
  launchLink(e, link) {
    if (!this.props.isDemoCard) {
      e.preventDefault();
      if (link.error) {
        // TODO: Create an error modal to display for SMART link that cannot be launched securely
        return null;
      }

      return window.open(this.remapUrl(link), '_blank');
    }

    return null;
  }

  /**
   * Helper function to build out the UI for the source of the Card
   * @param {*} source - Object as part of the card to build the UI for
   */
  renderSource(source) {
    if (!source.label) {
      return null;
    }
    let icon;
    if (source.icon) {
      icon = (
        <img
          className={styles['card-icon']}
          src={source.icon}
          alt="Could not fetch icon"
          width="100"
          height="100"
        />
      );
    }
    if (!this.props.isDemoCard) {
      return (
        <div className={styles['card-source']}>
          Source:
          {' '}
          <a
            className={styles['source-link']}
            href={source.url || '#'}
            onClick={(e) => this.launchSource(e)}
          >
            {' '}
            {source.label}
            {' '}
          </a>
          {' '}
          {icon}
          {' '}
        </div>
      );
    }
    return (
      <div className={styles['card-source']}>
        Source:
        <a // eslint-disable-line jsx-a11y/anchor-is-valid
          className={styles['source-link']}
          href="#"
          onClick={(e) => this.launchSource(e)}
        >
          {source.label}
          {' '}
        </a>
        {' '}
        {icon}
        {' '}
      </div>
    );
  }

  render() {
    const cards = sortCards(this.props.cardResponses.cards);
    const cardOutcomes = this.props.cardOutcomes || {};

    // Which row is open: the user's choice, or else the first warning or critical card not yet handled
    let { openKey } = this.state;
    if (openKey === undefined) {
      const firstUrgent = cards.findIndex((c) => INDICATOR_ORDER[c.indicator] >= 1 && !outcomeOf(c, cardOutcomes));
      openKey = firstUrgent >= 0 ? cardKey(cards[firstUrgent], firstUrgent) : null;
    }

    const renderedCards = [];
    cards.forEach((c, cardInd) => {
      const card = JSON.parse(JSON.stringify(c));
      const key = cardKey(card, cardInd);
      const isOpen = openKey === key;
      const outcome = outcomeOf(card, cardOutcomes);
      const indicator = INDICATOR_LABEL[card.indicator] ? card.indicator : 'info';

      // -- Source --
      const sourceSection = card.source && Object.keys(card.source).length
        ? this.renderSource(card.source)
        : '';

      // -- Detail (GFM enabled via remark-gfm plugin) --
      const detailSection = card.detail ? (
        <div className={styles['card-detail']}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
            {card.detail}
          </ReactMarkdown>
        </div>
      ) : (
        ''
      );

      // -- Suggestions --
      let suggestionsSection;
      if (card.suggestions) {
        suggestionsSection = card.suggestions.map((item, ind) => (
          <MuiButton
            key={ind}
            size="small"
            onClick={() => this.takeSuggestion(item, card)}
            variant="contained"
            disabled={Boolean(outcome)}
          >
            {item.label}
          </MuiButton>
        ));
      }

      // -- Links --
      let linksSection;
      if (card.links) {
        linksSection = card.links.map((link, ind) => {
          const isSmart = link.type === 'smart';
          const remappedUrl = this.remapUrl(link);

          const unlaunchable = isSmart && !remappedUrl;
          const unlaunchableNotice = unlaunchable
            ? 'Cannot launch SMART link without a SMART-enabled FHIR server'
            : '';

          return (
            <div key={ind}>
              <MuiButton
                size="small"
                disabled={unlaunchable}
                title={unlaunchableNotice}
                onClick={(e) => {
                  const launchedWindow = this.launchLink(e, link);
                  if (this.props.onAppLaunch) {
                    this.props.onAppLaunch(link, launchedWindow);
                  }
                }}
                variant="text"
              >
                {link.label}
              </MuiButton>
              <div className={styles.unlaunchable}>{unlaunchableNotice}</div>
            </div>
          );
        });
      }

      let dismissSection;
      if (card.uuid && !outcome) {
        const { overrideReasons } = card;
        if (overrideReasons && overrideReasons.length) {
          const menuId = `dismiss-menu-${card.uuid}`;
          const isMenuOpen = this.state.currentCardId === card.uuid && Boolean(this.state.dismissMenuAnchor);

          dismissSection = (
            <div key="dismiss">
              <MuiButton
                size="small"
                variant="outlined"
                aria-controls={isMenuOpen ? menuId : undefined}
                aria-expanded={isMenuOpen ? 'true' : undefined}
                aria-haspopup="menu"
                endIcon={<ArrowDropDownIcon />}
                onClick={(e) => this.handleDismissMenuOpen(e, card.uuid)}
              >
                Dismiss with reason
              </MuiButton>
              <Menu
                id={menuId}
                anchorEl={isMenuOpen ? this.state.dismissMenuAnchor : null}
                open={isMenuOpen}
                onClose={this.handleDismissMenuClose}
              >
                {overrideReasons.map((reason, idx) => (
                  <MenuItem
                    key={idx}
                    onClick={() => {
                      this.dismissCard(card, reason);
                      this.handleDismissMenuClose();
                    }}
                  >
                    {reason.display}
                  </MenuItem>
                ))}
              </Menu>
            </div>
          );
        } else {
          dismissSection = (
            <div key="dismiss">
              <MuiButton
                size="small"
                title="Dismiss Card"
                onClick={() => {
                  this.dismissCard(card);
                }}
                variant="outlined"
              >
                Dismiss
              </MuiButton>
            </div>
          );
        }
      }

      let outcomeChip = null;
      if (outcome) {
        const text = outcome.outcome === 'accepted'
          ? 'Accepted'
          : `Dismissed${outcome.reason ? `: ${outcome.reason}` : ''}`;
        outcomeChip = (
          <span className={cx(styles.outcome, styles[`outcome-${outcome.outcome}`])} title={text}>{text}</span>
        );
      }

      const panelId = `card-panel-${cardInd}`;
      renderedCards.push(
        <div
          key={key}
          className={cx(
            styles['decision-card'],
            styles[`alert-${indicator}`],
            isOpen && styles.open,
            outcome && styles.handled,
          )}
        >
          <button
            type="button"
            className={styles['card-row']}
            aria-expanded={isOpen}
            aria-controls={panelId}
            onClick={() => this.toggleRow(key, isOpen)}
          >
            <span className={styles.bar} aria-hidden="true" />
            <span className={styles.chip}>{INDICATOR_LABEL[indicator]}</span>
            <span className={styles['card-summary']}>{card.summary}</span>
            {outcomeChip}
            <span className={styles.chevron} aria-hidden={this.props.narrow ? 'true' : undefined}>
              {this.props.narrow
                ? (isOpen ? '\u25B4' : '\u25BE')
                : (isOpen ? 'Hide \u25B4' : 'Details \u25BE')}
            </span>
          </button>
          {isOpen && (
            <div id={panelId} className={styles['card-body']}>
              {sourceSection}
              {detailSection}
              <div className={styles['card-actions']}>
                <div className={styles['suggestions-section']}>
                  {suggestionsSection}
                </div>
                <div className={styles['dismiss-section']}>
                  {dismissSection}
                </div>
              </div>
              <div className={styles['links-section']}>
                {linksSection}
              </div>
            </div>
          )}
        </div>,
      );
    });
    if (renderedCards.length === 0) {
      // If a service that advertises the "potentiallyLongRunning" discovery
      // indicator is currently in flight, show a wait indicator instead of the empty state -
      // otherwise the user can't tell "no cards" from "still computing".
      if (this.props.awaitingLongRunning) {
        return (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '28px 20px',
              textAlign: 'center',
            }}
          >
            <CircularProgress sx={{ marginBottom: 2 }} />
            <Typography
              variant="h6"
              sx={{ color: '#666', fontWeight: 500, marginBottom: 1 }}
            >
              Analyzing patient data&hellip;
            </Typography>
            <Typography variant="body2" sx={{ color: '#999', maxWidth: 400 }}>
              This service advertised that it may take a few seconds to
              respond. Hold on while it computes.
            </Typography>
          </Box>
        );
      }
      return (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '28px 20px',
            textAlign: 'center',
          }}
        >
          <CheckCircleOutlineIcon
            sx={{
              fontSize: 64,
              color: '#9e9e9e',
              marginBottom: 2,
            }}
          />
          <Typography
            variant="h6"
            sx={{
              color: '#666',
              fontWeight: 500,
              marginBottom: 1,
            }}
          >
            No recommendations to display
          </Typography>
          <Typography
            variant="body2"
            sx={{
              color: '#999',
              maxWidth: 400,
            }}
          >
            All clear! No clinical decision support cards are available for this context.
          </Typography>
        </Box>
      );
    }
    // A long-running service is refreshing the data we're already showing.
    // Surface a thin progress bar above the existing cards so the user knows
    // fresher results are on the way, without blanking the chart.
    const refreshIndicator = this.props.awaitingLongRunning ? (
      <Box sx={{ marginBottom: 1 }}>
        <LinearProgress />
        <Typography
          variant="caption"
          sx={{ color: '#666', display: 'block', marginTop: 0.5 }}
        >
          Re-analyzing patient data&hellip;
        </Typography>
      </Box>
    ) : null;

    const counts = ['critical', 'warning', 'info']
      .map((ind) => [ind, cards.filter((c) => (c.indicator || 'info') === ind).length])
      .filter(([, n]) => n > 0);

    return (
      <div className={cx(this.props.narrow && styles.narrow)}>
        {refreshIndicator}
        <div className={styles.counts}>
          {counts.map(([ind, n]) => (
            <span key={ind} className={cx(styles.count, styles[`count-${ind}`])}>
              {`${n} ${INDICATOR_LABEL[ind].toLowerCase()}`}
            </span>
          ))}
          <span className={styles['counts-hint']}>Open a row for details and actions.</span>
        </div>
        <div className={styles.rows}>
          {renderedCards}
        </div>
      </div>
    );
  }
}

CardList.propTypes = propTypes;

const mapStateToProps = (state, ownProps) => {
  const servicesByHook = getServicesByHook(
    state.hookState.currentHook,
    state.cdsServicesState.configuredServices,
  );
  const pending = state.serviceExchangeState.pending || {};
  // True iff any currently in-flight service for this hook advertised the
  // OPTIONAL "potentiallyLongRunning" boolean in its discovery document.
  const awaitingLongRunning = Object.entries(servicesByHook).some(
    ([url, service]) => pending[url]
      && service
      && service.potentiallyLongRunning === true,
  );
  return {
    ...ownProps,
    cardResponses: getCardsFromServices(state, Object.keys(servicesByHook)),
    launchLinks: state.serviceExchangeState.launchLinks,
    cardOutcomes: state.serviceExchangeState.cardOutcomes || {},
    awaitingLongRunning,
  };
};

export default connect(
  mapStateToProps,
)(CardList);
