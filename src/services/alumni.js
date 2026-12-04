import { db } from 'utils/mongoConnector';
import { pass, fail } from 'utils/res';
import { ALUMNI_COLLECTION, ALUMNI_SYNC_COLLECTION, LATEST_SYNC_ID } from 'utils/alumniSync';

export const getAllAlumni = async () => {
  try {
    const collection = db.collection(ALUMNI_COLLECTION);

    const res = await collection
      .find({}, { projection: { _id: 0, syncedAt: 0 } })
      .sort({ name: 1 })
      .toArray();

    return pass({
      alumni: res
    });
  } catch (error) {
    return fail(error);
  }
};

export const getLatestAlumniSync = async () => {
  try {
    const collection = db.collection(ALUMNI_SYNC_COLLECTION);

    const res = await collection.findOne({ _id: LATEST_SYNC_ID }, { projection: { _id: 0 } });

    return pass({
      sync: res
    });
  } catch (error) {
    return fail(error);
  }
};
