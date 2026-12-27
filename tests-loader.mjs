/* Maps @netlify/blobs onto the in-memory stub above, so tests exercise
   the real handlers. Run the suite as:
     node --import ./tests-loader.mjs tests-brand.mjs                   */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
register('./tests-loader-hooks.mjs', pathToFileURL('./'));
