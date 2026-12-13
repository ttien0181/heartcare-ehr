import React, { useEffect } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import Snackbar from '@mui/material/Snackbar';
import MuiButton from '@mui/material/Button';

import { commitCardFeedback, undoCardFeedback } from '../../actions/service-exchange-actions';

// Heartcare EHR: how long an accept or dismiss can be undone before its feedback goes to the CDS Service
export const UNDO_WINDOW_MS = 10000;

// Set on <body> while the notice shows; main-view.css and patient-view.css add room at the bottom
export const NOTICE_OPEN_CLASS = 'feedback-notice-open';

/**
 * Heartcare EHR: a notice saying what was just done to a card, with Undo. When it times out or is closed, the
 * feedback is sent. MUI pauses the timer while the pointer is over the notice and while the window is not focused.
 */
export const FeedbackToast = ({ pending, commit, undo }) => {
  // While the notice shows, the page gets room at the bottom, so what it covers can be scrolled above it
  useEffect(() => {
    document.body.classList.toggle(NOTICE_OPEN_CLASS, Boolean(pending));
    return () => document.body.classList.remove(NOTICE_OPEN_CLASS);
  }, [pending]);

  // The page is closing: send what is waiting, with keepalive so the request can finish
  useEffect(() => {
    if (!pending) {
      return undefined;
    }
    const onPageHide = () => commit(pending.id, true);
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [pending, commit]);

  return (
    <Snackbar
      key={pending ? pending.id : 'none'}
      open={Boolean(pending)}
      autoHideDuration={UNDO_WINDOW_MS}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      onClose={(event, reason) => {
        if (reason === 'clickaway' || !pending) {
          return;
        }
        commit(pending.id);
      }}
      message={pending ? pending.message : ''}
      ContentProps={{ role: 'status', sx: { maxWidth: 640 } }}
      action={pending ? (
        <MuiButton size="small" sx={{ color: '#9fc3ff', fontWeight: 600 }} onClick={() => undo(pending.id)}>
          Undo
        </MuiButton>
      ) : null}
    />
  );
};

FeedbackToast.propTypes = {
  /** The accept or dismiss waiting behind the notice: { id, message, ... } */
  pending: PropTypes.object,
  commit: PropTypes.func.isRequired,
  undo: PropTypes.func.isRequired,
};

const mapStateToProps = (state) => ({
  pending: state.serviceExchangeState.pendingFeedback,
});

const mapDispatchToProps = (dispatch) => ({
  commit: (id, keepalive = false) => dispatch({ ...commitCardFeedback(id), keepalive }),
  undo: (id) => dispatch(undoCardFeedback(id)),
});

export default connect(mapStateToProps, mapDispatchToProps)(FeedbackToast);
