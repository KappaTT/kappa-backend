/**
 * Create (or refresh) a test account in a LOCAL database and print a one-time secret code to sign in with.
 * Google sign-in needs real OAuth client IDs, so locally you sign in with the app's "secret code" option.
 *
 * Usage:
 *   yarn create-local-user                     # test.brother@illinois.edu, a regular brother
 *   yarn create-local-user you@illinois.edu    # any email
 *   yarn create-local-user --pnm               # a PNM account, to check what new members can see
 *
 * Refuses to run unless MONGODB_URI points at this machine, so it can never touch the real database.
 */

const path = require('path');
const crypto = require('crypto');
const { MongoClient } = require('mongodb');

const secrets = require(path.join(__dirname, '..', 'serverless-config', 'secrets.json'));

const LOCAL_URI = /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/;

const main = async () => {
  if (!LOCAL_URI.test(secrets.MONGODB_URI)) {
    throw new Error('MONGODB_URI is not a local database. This script only runs against localhost.');
  }

  const args = process.argv.slice(2);
  const isPNM = args.includes('--pnm');
  const email = (args.find((arg) => !arg.startsWith('--')) || 'test.brother@illinois.edu').toLowerCase();

  const secretCode = String(crypto.randomInt(100000, 1000000));
  const secretCodeExpiration = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const client = await MongoClient.connect(secrets.MONGODB_URI, { useNewUrlParser: true, useUnifiedTopology: true });

  try {
    await client
      .db('ThetaTau')
      .collection('users')
      .updateOne(
        { email },
        {
          $set: { secretCode, secretCodeExpiration },
          $setOnInsert: {
            email,
            familyName: 'Tester',
            givenName: 'Local',
            semester: 'Fall 2024',
            gradYear: 'Spring 2028',
            // filled in so the app skips its "complete your profile" onboarding step
            firstYear: '2024',
            phone: '2175550100',
            type: isPNM ? 'PNM' : 'B',
            role: '',
            privileged: false
          }
        },
        { upsert: true }
      );
  } finally {
    await client.close();
  }

  console.log(`Local user ${email} is ready.`);
  console.log(`Sign in with secret code: ${secretCode}  (valid for 24 hours)`);
};

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
