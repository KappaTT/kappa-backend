import { JWT } from 'google-auth-library';

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const READ_ONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';

/**
 * Read whole tabs from a Google Sheet as a service account.
 *
 * The sheet must be shared (Viewer is enough) with the service account's email. Returns an object keyed by
 * tab name whose values are arrays of rows, the same shape `buildAlumni` expects.
 */
export const readSheetTabs = async ({ spreadsheetId, tabs, serviceAccountEmail, serviceAccountKey }) => {
  const client = new JWT({
    email: serviceAccountEmail,
    // keys pasted into JSON config keep their newlines escaped
    key: serviceAccountKey.replace(/\\n/g, '\n'),
    scopes: [READ_ONLY_SCOPE]
  });

  const ranges = tabs.map((tab) => `ranges=${encodeURIComponent(tab)}`).join('&');

  const res = await client.request({
    url: `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${ranges}`
  });

  const result = {};

  tabs.forEach((tab, index) => {
    result[tab] = res.data.valueRanges[index].values || [];
  });

  return result;
};
