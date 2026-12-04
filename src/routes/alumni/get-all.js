import middyfy from 'middleware';
import createHttpError from 'http-errors';

import { getAllAlumni, getLatestAlumniSync } from 'services/alumni';
import { getMajorTable } from 'utils/majors';

const _handler = async (event, context) => {
  if (!event.authorized) {
    throw new createHttpError.Unauthorized('Not authorized to view alumni');
  }

  const [foundAlumni, foundSync] = await Promise.all([getAllAlumni(), getLatestAlumniSync()]);

  if (!foundAlumni.success || !foundSync.success) {
    throw new createHttpError.InternalServerError('Could not get alumni');
  }

  return {
    statusCode: 200,
    body: {
      alumni: foundAlumni.data.alumni,
      majors: getMajorTable(),
      lastSyncedAt: foundSync.data.sync?.syncedAt || null
    }
  };
};

export const handler = middyfy(_handler, {
  authorized: true,
  useMongo: true
});
