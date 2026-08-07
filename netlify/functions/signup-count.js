/**
 * Returns the number of CONFIRMED signups. Public, but exposes only a count —
 * never an email address. Powers the counter on the homepage.
 */
import { getStore } from '@netlify/blobs';

export const handler = async () => {
  try {
    const store = getStore('waitlist');
    const { blobs } = await store.list({ prefix: 'confirmed/' });
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
      body: JSON.stringify({ count: blobs.length })
    };
  } catch (err) {
    console.error('signup-count failed:', err);
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: null })
    };
  }
};
