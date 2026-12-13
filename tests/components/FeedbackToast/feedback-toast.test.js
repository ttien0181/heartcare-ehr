import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';

import { FeedbackToast, UNDO_WINDOW_MS, NOTICE_OPEN_CLASS } from '../../../src/components/FeedbackToast/feedback-toast';

describe('FeedbackToast', () => {
  const pending = { id: 3, message: 'Removed Ibuprofen 400 MG Oral Tablet from the order.' };

  it('shows nothing when no action waits', () => {
    render(<FeedbackToast pending={null} commit={jest.fn()} undo={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('says what was done and offers Undo', () => {
    const undo = jest.fn();
    const commit = jest.fn();
    render(<FeedbackToast pending={pending} commit={commit} undo={undo} />);
    expect(screen.getByText(pending.message)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledWith(3);
    expect(commit).not.toHaveBeenCalled();
  });

  it('sends the feedback when the notice times out', () => {
    jest.useFakeTimers();
    const commit = jest.fn();
    render(<FeedbackToast pending={pending} commit={commit} undo={jest.fn()} />);
    act(() => { jest.advanceTimersByTime(UNDO_WINDOW_MS - 100); });
    expect(commit).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(200); });
    expect(commit).toHaveBeenCalledWith(3);
    jest.useRealTimers();
  });

  it('gives the page room at the bottom only while it shows', () => {
    const { rerender } = render(<FeedbackToast pending={pending} commit={jest.fn()} undo={jest.fn()} />);
    expect(document.body.classList.contains(NOTICE_OPEN_CLASS)).toBe(true);
    rerender(<FeedbackToast pending={null} commit={jest.fn()} undo={jest.fn()} />);
    expect(document.body.classList.contains(NOTICE_OPEN_CLASS)).toBe(false);
  });

  it('sends with keepalive when the page closes', () => {
    const commit = jest.fn();
    render(<FeedbackToast pending={pending} commit={commit} undo={jest.fn()} />);
    window.dispatchEvent(new Event('pagehide'));
    expect(commit).toHaveBeenCalledWith(3, true);
  });
});
