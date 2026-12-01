import middyfy from 'middleware';
import createHttpError from 'http-errors';
import oc from 'js-optchain';

import { createExcuse, getUserEventRecords } from 'services/event';

const _handler = async (event, context) => {
  if (!event.authorized) {
    throw new createHttpError.Unauthorized('Not authorized');
  }

  const ocBody = oc(event.body, {
    excuse: {
      eventId: '',
      reason: '',
      late: false
    }
  });

  if (ocBody.excuse.eventId === '' || ocBody.excuse.reason === '') {
    throw new createHttpError.BadRequest('Missing required fields');
  }

  const existingRecords = await getUserEventRecords(event.user.email, ocBody.excuse.eventId);

  if (!existingRecords.success) {
    throw new createHttpError.InternalServerError('Could not create excuse');
  }

  // An excuse on top of a check-in (or a second excuse) would earn the event's points twice
  if (existingRecords.data.attendance) {
    throw new createHttpError.BadRequest('You already checked in to this event');
  }

  if (existingRecords.data.excuse) {
    throw new createHttpError.BadRequest('You already requested an excuse for this event');
  }

  let newExcuse = {
    ...ocBody.excuse,
    email: event.user.email
  };

  const createdExcuse = await createExcuse(newExcuse);

  if (!createdExcuse.success) {
    throw new createHttpError.InternalServerError('Could not create excuse');
  }

  // Another request created the excuse between the check above and this one
  if (!createdExcuse.data.created) {
    throw new createHttpError.BadRequest('You already requested an excuse for this event');
  }

  console.log('Created excuse', createdExcuse);

  return {
    statusCode: 200,
    body: {
      excused: [createdExcuse.data.excuse]
    }
  };
};

export const handler = middyfy(_handler, {
  authorized: true,
  useMongo: true
});
