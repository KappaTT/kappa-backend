import middy from '@middy/core';
import doNotWaitForEmptyEventLoop from '@middy/do-not-wait-for-empty-event-loop';

import mongoConnector, { db } from 'utils/mongoConnector';
import { readSheetTabs } from 'utils/googleSheets';
import { syncAlumni } from 'utils/alumniSync';

/**
 * Runs once a day on a schedule (see serverless.yml) to copy the alumni spreadsheet into the database, so the
 * apps are at most a day behind the sheet. This is not an HTTP route, so it skips the usual middyfy stack.
 *
 * Errors are thrown rather than swallowed so a failed sync shows up as a failed invocation in CloudWatch.
 */
const _handler = async (event, context) => {
  const spreadsheetId = process.env.ALUMNI_SPREADSHEET_ID;
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const serviceAccountKey = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

  if (!spreadsheetId || !serviceAccountEmail || !serviceAccountKey) {
    throw new Error(
      'Alumni sync is not configured: set the ALUMNI_SPREADSHEET_ID and GOOGLE_SERVICE_ACCOUNT_* secrets'
    );
  }

  if (!db) {
    throw new Error('Alumni sync could not connect to MongoDB');
  }

  const result = await syncAlumni({
    database: db,
    source: 'google-sheets',
    peopleTab: process.env.ALUMNI_PEOPLE_TAB || undefined,
    readTabs: (tabs) => readSheetTabs({ spreadsheetId, tabs, serviceAccountEmail, serviceAccountKey })
  });

  console.log('Synced alumni', JSON.stringify(result));

  return result;
};

export const handler = middy(_handler)
  .use(mongoConnector({ databaseURI: process.env.MONGODB_URI }))
  .use(doNotWaitForEmptyEventLoop({ runOnBefore: true, runOnError: true }));
