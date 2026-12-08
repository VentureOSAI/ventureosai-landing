/**
 * Returns the number of CONFIRMED signups. Public, but exposes only a count —
 * never an email address. Powers the counter on the homepage.
 */
import { getStore } from '@netlify/blobs';

// Netlify Blobs is meant to configure itself inside functions, but on some sites
// it does not. If NETLIFY_SITE_ID and NETLIFY_BLOBS_TOKEN are set we pass them
// explicitly; otherwise we fall back to the automatic wiring.
const SITE_ID = process.env.NETLIFY_SITE_ID || process.env.SITE_ID;
const BLOBS_TOKEN = process.env.NETLIFY_BLOBS_TOKEN;
const openStore = (opts = {}) =>
  SITE_ID && BLOBS_TOKEN
    ? getStore({ name: 'waitlist', siteID: SITE_ID, token: BLOBS_TOKEN, ...opts })
    : getStore({ name: 'waitlist', ...opts });


export const handler = async () => {
  try {
    const store = openStore();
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
