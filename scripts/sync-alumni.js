/**
 * Copy the alumni spreadsheet into the `alumni` collection by hand. In production the same sync runs daily
 * on a schedule (src/routes/auto/sync-alumni.js); this script is for local development and one-off refreshes.
 *
 * Usage:
 *   yarn sync-alumni                                   # read the live Google Sheet (needs the service account secrets)
 *   yarn sync-alumni --sample                          # load the fake alumni in scripts/fixtures/alumni
 *   yarn sync-alumni --csv <people.csv> <employment.csv>  # load "Download as CSV" exports of the people tab
 *                                                         (master or Solange_Work) and the Employment tab
 *
 * Writes to whatever MONGODB_URI is in serverless-config/secrets.json, so point that at a local database
 * before trying it.
 */

const fs = require('fs');
const path = require('path');
const { MongoClient } = require('mongodb');

// the sync code is shared with the Lambda and written as ES modules, so compile it on the fly
require('@babel/register')({ only: [path.join(__dirname, '..', 'src')] });

const { syncAlumni } = require('../src/utils/alumniSync');
const { readSheetTabs } = require('../src/utils/googleSheets');
const { parseCSV } = require('../src/utils/csv');

const secrets = require(path.join(__dirname, '..', 'serverless-config', 'secrets.json'));

const SAMPLE_DIR = path.join(__dirname, 'fixtures', 'alumni');

// the CSV files stand in for whichever tabs the sync asks for: people first, then Employment
const csvReader = (peoplePath, employmentPath) => async ([peopleTab, employmentTab]) => ({
  [peopleTab]: parseCSV(fs.readFileSync(peoplePath, 'utf8')),
  [employmentTab]: parseCSV(fs.readFileSync(employmentPath, 'utf8'))
});

const getSource = (args) => {
  if (args[0] === '--sample') {
    return {
      source: 'sample',
      readTabs: csvReader(path.join(SAMPLE_DIR, 'master.csv'), path.join(SAMPLE_DIR, 'employment.csv'))
    };
  }

  if (args[0] === '--csv') {
    if (args.length !== 3) {
      throw new Error('Usage: yarn sync-alumni --csv <master.csv> <employment.csv>');
    }

    return {
      source: 'csv',
      readTabs: csvReader(path.resolve(args[1]), path.resolve(args[2]))
    };
  }

  const {
    ALUMNI_SPREADSHEET_ID,
    ALUMNI_PEOPLE_TAB,
    GOOGLE_SERVICE_ACCOUNT_EMAIL,
    GOOGLE_SERVICE_ACCOUNT_KEY
  } = secrets;

  if (!ALUMNI_SPREADSHEET_ID || !GOOGLE_SERVICE_ACCOUNT_EMAIL || !GOOGLE_SERVICE_ACCOUNT_KEY) {
    throw new Error(
      'Reading the Google Sheet needs ALUMNI_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL and ' +
        'GOOGLE_SERVICE_ACCOUNT_KEY in serverless-config/secrets.json. Use --sample or --csv to test without them.'
    );
  }

  return {
    source: 'google-sheets',
    peopleTab: ALUMNI_PEOPLE_TAB || undefined,
    readTabs: (tabs) =>
      readSheetTabs({
        spreadsheetId: ALUMNI_SPREADSHEET_ID,
        tabs,
        serviceAccountEmail: GOOGLE_SERVICE_ACCOUNT_EMAIL,
        serviceAccountKey: GOOGLE_SERVICE_ACCOUNT_KEY
      })
  };
};

const main = async () => {
  const { source, readTabs, peopleTab } = getSource(process.argv.slice(2));

  const client = await MongoClient.connect(secrets.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
  });

  try {
    const result = await syncAlumni({ database: client.db('ThetaTau'), readTabs, source, peopleTab });
    const { stats } = result;

    console.log(`Synced alumni from ${source}`);
    console.log(`  ${result.upserted} alumni saved, ${result.removed} removed (no longer in the sheet)`);
    console.log(
      `  ${stats.rows} rows read: ${stats.skippedNotGraduated} not graduated yet, ${stats.skippedMissingId} missing an ID or name`
    );
    console.log(
      `  jobs from Employment tab: ${stats.jobsFromEmployment}, from master columns: ${stats.jobsFromMaster}`
    );

    if (stats.duplicateIds.length > 0) {
      console.warn(`  duplicate Record_IDs (last row wins): ${stats.duplicateIds.join(', ')}`);
    }
  } finally {
    await client.close();
  }
};

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
