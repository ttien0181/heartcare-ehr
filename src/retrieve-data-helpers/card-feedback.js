import axios from 'axios';
import generateJWT from './jwt-generator';

/**
 * Send one card's feedback to the CDS Service's feedback endpoint (CDS Hooks 2.0).
 * keepalive: the page is being closed; fetch with keepalive lets the request finish.
 */
export default function sendFeedback(serviceUrl, cardFeedback, { keepalive = false } = {}) {
  const feedbackEndpoint = `${serviceUrl}/feedback`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${generateJWT(feedbackEndpoint)}`,
  };
  const data = { feedback: [cardFeedback] };
  if (keepalive && typeof fetch === 'function') {
    return fetch(feedbackEndpoint, {
      method: 'POST', headers, body: JSON.stringify(data), keepalive: true,
    }).catch(() => {});
  }
  return axios({
    method: 'POST', url: feedbackEndpoint, headers, data,
  }).catch(() => {});
}
