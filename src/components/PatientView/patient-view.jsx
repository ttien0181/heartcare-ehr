import React, { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import cx from 'classnames';

import CardList from '../CardList/card-list';
import PatientSummary from '../PatientSummary/patient-summary';
import styles from './patient-view.css';
import cdsExecution from '../../middleware/cds-execution';

const propTypes = {
  /**
   * Flag to determine if the CDS Developer Panel is displayed or not
   */
  isContextVisible: PropTypes.bool.isRequired,
};

cdsExecution.registerTriggerHandler('face-sheet/patient-view', {
  needExplicitTrigger: false,
  onSystemActions: () => { },
  onMessage: () => { },
  generateContext: () => ({ }), // no special context
});

// Heartcare EHR: from this window width, with the CDS Developer Panel closed, the cards sit in a column at the right
export const TWO_COLUMN_MIN_WIDTH = 1200;

const useWindowWidth = () => {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
};

/**
 * Left-hand side on the mock-EHR view that displays the cards and relevant UI for the patient-view hook.
 * Heartcare EHR: on a wide page the chart summary is on the left and the cards on the right, in a column that stays
 * on screen while the chart scrolls. Otherwise the cards come right under the patient's name, above the chart boxes,
 * so they are on the first screen either way.
 */
export const PatientView = (props) => {
  const isHalfView = props.isContextVisible ? styles['half-view'] : '';
  const width = useWindowWidth();
  const twoColumns = !props.isContextVisible && width >= TWO_COLUMN_MIN_WIDTH;

  const cards = (
    <section className={styles.cds} aria-label="Decision support">
      <h2 className={styles['cards-title']}>Decision support</h2>
      <CardList takeSuggestion={() => { }} narrow={twoColumns} />
    </section>
  );

  return (
    <div className={cx(styles['patient-view'], isHalfView)}>
      <h1 className={styles['view-title']}>Patient View</h1>
      {twoColumns ? (
        <div className={styles['two-columns']}>
          <div className={styles.chart}>
            <PatientSummary narrow />
          </div>
          <div className={styles['cds-column']}>
            {cards}
          </div>
        </div>
      ) : (
        <PatientSummary between={cards} />
      )}
    </div>
  );
};

PatientView.propTypes = propTypes;

const mapStateToProps = (state) => ({
  isContextVisible: state.hookState.isContextVisible,
});

export default connect(mapStateToProps)(PatientView);
