import { buildAlumni } from './alumniSheet';

/**
 * Shared by the daily scheduled Lambda (routes/auto/sync-alumni) and the local `yarn sync-alumni` script.
 *
 * Only relative imports here (no `utils/...` aliases): the script loads this file with @babel/register,
 * outside of webpack, where the aliases don't exist.
 */

export const ALUMNI_COLLECTION = 'alumni';
export const ALUMNI_SYNC_COLLECTION = 'alumniSync';
export const LATEST_SYNC_ID = 'latest';

export const MASTER_TAB = 'master';
export const EMPLOYMENT_TAB = 'Employment';

/**
 * Make the `alumni` collection match a fresh read of the spreadsheet: upsert everyone by Record_ID, then drop
 * anyone who wasn't in this read. Upserting first means readers never see an empty collection mid-sync.
 */
export const replaceAlumni = async (database, { alumni, stats, source, syncedAt }) => {
  if (alumni.length === 0) {
    // an empty read is far more likely to be a sharing or tab-name problem than a real empty roster
    throw new Error('Refusing to sync: the spreadsheet produced no alumni');
  }

  const collection = database.collection(ALUMNI_COLLECTION);

  await collection.createIndex({ recordId: 1 }, { unique: true });

  await collection.bulkWrite(
    alumni.map((alum) => ({
      replaceOne: {
        filter: { recordId: alum.recordId },
        replacement: { ...alum, syncedAt },
        upsert: true
      }
    })),
    { ordered: false }
  );

  const removed = await collection.deleteMany({ syncedAt: { $ne: syncedAt } });

  await database
    .collection(ALUMNI_SYNC_COLLECTION)
    .replaceOne(
      { _id: LATEST_SYNC_ID },
      { syncedAt: syncedAt.toISOString(), source, stats, removed: removed.deletedCount },
      { upsert: true }
    );

  return {
    upserted: alumni.length,
    removed: removed.deletedCount
  };
};

/**
 * Read the spreadsheet with `readTabs` (Google Sheets or local CSV files), rebuild the alumni documents, and
 * store them. `readTabs` resolves to `{ master: rows, Employment: rows }`.
 */
export const syncAlumni = async ({ database, readTabs, source, now = new Date() }) => {
  const tabs = await readTabs([MASTER_TAB, EMPLOYMENT_TAB]);

  const { alumni, stats } = buildAlumni({
    masterValues: tabs[MASTER_TAB],
    employmentValues: tabs[EMPLOYMENT_TAB],
    now
  });

  const result = await replaceAlumni(database, { alumni, stats, source, syncedAt: now });

  return {
    ...result,
    stats
  };
};
