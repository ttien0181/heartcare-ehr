import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';

import { CardList } from '../../../src/components/CardList/card-list';

describe('Card List component', () => {
  let cardResponses;

  beforeEach(() => {
    cardResponses = {
        cards : [{
          links : [
            {
              type : "smart",
              url : "https://test-url.com"
            }
          ]
        }]
      }
  });

  it('does not error on empty launchLinks when link type is smart', () => {
    render(<CardList cardResponses={cardResponses} takeSuggestion={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Details/ }));
    expect(screen.getByText('Cannot launch SMART link without a SMART-enabled FHIR server')).toBeInTheDocument();
  });
});

describe('Card List compact rows', () => {
  const serviceUrl = 'https://cds.example/cds-services/x';
  const cards = [
    { uuid: 'i1', indicator: 'info', summary: 'Info card', detail: 'info detail', serviceUrl },
    {
      uuid: 'w1', indicator: 'warning', summary: 'Warning card', detail: 'warning detail', serviceUrl,
      overrideReasons: [{ code: 'r1', display: 'Reason one' }],
    },
  ];

  it('lists the most urgent card first and opens it; other rows stay closed', () => {
    render(<CardList cardResponses={{ cards }} takeSuggestion={jest.fn()} />);
    const rows = screen.getAllByRole('button', { expanded: undefined }).filter((b) => b.hasAttribute('aria-expanded'));
    expect(rows[0]).toHaveTextContent('Warning card');
    expect(rows[0]).toHaveAttribute('aria-expanded', 'true');
    expect(rows[1]).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('warning detail')).toBeInTheDocument();
    expect(screen.queryByText('info detail')).not.toBeInTheDocument();
    expect(screen.getByText('1 warning')).toBeInTheDocument();
  });

  it('marks a handled card instead of offering the actions again', () => {
    render(
      <CardList
        cardResponses={{ cards }}
        cardOutcomes={{ [serviceUrl]: { w1: { outcome: 'overridden', reason: 'Reason one' } } }}
        takeSuggestion={jest.fn()}
      />,
    );
    expect(screen.getByText('Dismissed: Reason one')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Warning card/ }));
    expect(screen.getByText('warning detail')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Dismiss with reason/ })).not.toBeInTheDocument();
  });
});


describe('Card List: dismiss waits behind Undo', () => {
  const serviceUrl = 'https://cds.example/cds-services/y';
  it('keeps the card, marked, and queues the feedback with the reason', () => {
    const store = require('../../../src/store/store').default;
    const cards = [{
      uuid: 'w9', indicator: 'warning', summary: 'Warning nine', serviceUrl,
      overrideReasons: [{ code: 'r1', display: 'Reason one', system: 'http://x' }],
    }];
    render(<CardList cardResponses={{ cards }} takeSuggestion={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Dismiss with reason/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Reason one' }));
    const { pendingFeedback, cardOutcomes } = store.getState().serviceExchangeState;
    expect(pendingFeedback.feedback.overrideReason.reason).toEqual({ code: 'r1', system: 'http://x' });
    expect(pendingFeedback.message).toBe('Dismissed "Warning nine" (Reason one).');
    expect(cardOutcomes[serviceUrl].w9.outcome).toBe('overridden');
  });
});
