import { db } from 'utils/mongoConnector';
import { ObjectID } from 'mongodb';
import { pass, fail } from 'utils/res';
import { projectChanges } from 'services/mongoHelper';

export const POINT_CATEGORIES = ['BRO', 'RUSH', 'PROF', 'PHIL', 'DIV', 'ANY'];

export const getAllEvents = async (user) => {
  try {
    const collection = db.collection('events');

    const projection = user.privileged
      ? undefined
      : {
          eventCode: 0
        };

    const res = await collection
      .find(
        {},
        {
          projection
        }
      )
      .toArray();

    return pass({
      events: res
    });
  } catch (error) {
    return fail(error);
  }
};

export const createEvent = async (event) => {
  try {
    const collection = db.collection('events');

    const res = await collection.insertOne(event);

    return pass({
      event: res.ops[0]
    });
  } catch (error) {
    return fail(error);
  }
};

export const updateEvent = async (_id, changes) => {
  try {
    const collection = db.collection('events');

    const res = await collection.findOneAndUpdate(
      {
        _id: new ObjectID(_id)
      },
      {
        $set: changes
      },
      {
        returnOriginal: false,
        returnNewDocument: true
      }
    );

    return pass({
      event: res.value
    });
  } catch (error) {
    return fail(error);
  }
};

export const deleteEvent = async (event) => {
  try {
    await db.collection('events').deleteOne({
      _id: new ObjectID(event._id)
    });

    await db.collection('attendance').deleteMany({
      eventId: new ObjectID(event._id)
    });

    await db.collection('excuses').deleteMany({
      eventId: new ObjectID(event._id)
    });

    return pass({
      event
    });
  } catch (error) {
    return fail(error);
  }
};

export const getAttendanceByEvent = async (event) => {
  try {
    const attended = await db
      .collection('attendance')
      .find({
        eventId: new ObjectID(event._id)
      })
      .toArray();

    const excused = await db
      .collection('excuses')
      .find({
        eventId: new ObjectID(event._id)
      })
      .toArray();

    return pass({
      attended,
      excused
    });
  } catch (error) {
    return fail(error);
  }
};

export const getAttendanceByUser = async (user) => {
  try {
    const attended = await db
      .collection('attendance')
      .find({
        email: user.email
      })
      .toArray();

    const excused = await db
      .collection('excuses')
      .find({
        email: user.email
      })
      .toArray();

    return pass({
      attended,
      excused
    });
  } catch (error) {
    return fail(error);
  }
};

export const verifyAttendanceCode = async (attendance) => {
  try {
    const collection = db.collection('events');

    const matchingEvent = await collection.findOne({
      _id: new ObjectID(attendance.eventId)
    });

    if (!matchingEvent) {
      return fail({
        message: 'Event not found'
      });
    }

    if (matchingEvent.eventCode !== attendance.eventCode) {
      return fail({
        message: 'Invalid code'
      });
    }

    return pass();
  } catch (error) {
    return fail(error);
  }
};

export const createAttendance = async (attendance) => {
  try {
    const collection = db.collection('attendance');

    const record = {
      email: attendance.email,
      eventId: new ObjectID(attendance.eventId)
    };

    // Upsert so checking in again (a second device, a retry) returns the existing record instead of adding a
    // duplicate that would be counted twice
    const res = await collection.findOneAndUpdate(
      record,
      {
        $setOnInsert: record
      },
      {
        upsert: true,
        returnOriginal: false
      }
    );

    return pass({
      attendance: res.value
    });
  } catch (error) {
    return fail(error);
  }
};

export const createBulkAttendance = async (eventId, emails) => {
  try {
    const collection = db.collection('attendance');

    const eventObjectId = new ObjectID(eventId);

    // Upsert each brother once so anyone who already has a record for this event is not added again
    const operations = [...new Set(emails)].map((email) => ({
      updateOne: {
        filter: {
          email,
          eventId: eventObjectId
        },
        update: {
          $setOnInsert: {
            email,
            eventId: eventObjectId
          }
        },
        upsert: true
      }
    }));

    await collection.bulkWrite(operations, {
      ordered: false
    });

    const attended = await collection
      .find({
        eventId: eventObjectId
      })
      .toArray();

    return pass({
      attended
    });
  } catch (error) {
    return fail(error);
  }
};

/**
 * Get a user's attendance and excuse records for a single event, if any.
 */
export const getUserEventRecords = async (email, eventId) => {
  try {
    const eventObjectId = new ObjectID(eventId);

    const [attendance, excuse] = await Promise.all([
      db.collection('attendance').findOne({ email, eventId: eventObjectId }),
      db.collection('excuses').findOne({ email, eventId: eventObjectId })
    ]);

    return pass({
      attendance,
      excuse
    });
  } catch (error) {
    return fail(error);
  }
};

export const createExcuse = async (excuse, approved = false) => {
  try {
    const collection = db.collection('excuses');

    const eventId = new ObjectID(excuse.eventId);

    // Upsert so requests arriving together (a double submit, two devices) cannot create two excuses for one event
    const res = await collection.findOneAndUpdate(
      {
        email: excuse.email,
        eventId
      },
      {
        $setOnInsert: {
          email: excuse.email,
          eventId,
          reason: excuse.reason,
          late: excuse.late,
          approved
        }
      },
      {
        upsert: true,
        returnOriginal: false
      }
    );

    return pass({
      excuse: res.value,
      created: res.lastErrorObject?.updatedExisting !== true
    });
  } catch (error) {
    return fail(error);
  }
};

export const getPendingExcuses = async (user) => {
  try {
    const match = {
      approved: false
    };

    if (!user.privileged) {
      match.email = user.email;
    }

    const res = await db
      .collection('excuses')
      .aggregate([
        {
          $match: match
        },
        {
          $lookup: {
            from: 'events',
            localField: 'eventId',
            foreignField: '_id',
            as: 'event'
          }
        },
        {
          $project: {
            _id: 1,
            eventId: 1,
            email: 1,
            reason: 1,
            late: 1,
            approved: 1,
            title: { $arrayElemAt: ['$event.title', 0] },
            start: { $arrayElemAt: ['$event.start', 0] }
          }
        }
      ])
      .toArray();

    return pass({
      excuses: res
    });
  } catch (error) {
    return fail(error);
  }
};

export const approveExcuse = async (excuse) => {
  try {
    const collection = db.collection('excuses');

    const res = await collection.findOneAndUpdate(
      {
        _id: new ObjectID(excuse._id)
      },
      {
        $set: {
          approved: true
        }
      },
      {
        returnOriginal: false,
        returnNewDocument: true
      }
    );

    return pass({
      excuse: res.value
    });
  } catch (error) {
    return fail(error);
  }
};

export const rejectExcuse = async (excuse) => {
  try {
    const collection = db.collection('excuses');

    const res = await collection.deleteOne({
      _id: new ObjectID(excuse._id)
    });

    return pass({
      excuse
    });
  } catch (error) {
    return fail(error);
  }
};

export const getAllPointEvents = async (user) => {
  try {
    const attended = await db
      .collection('attendance')
      .aggregate([
        {
          $match: {
            email: user.email
          }
        },
        {
          $lookup: {
            from: 'events',
            localField: 'eventId',
            foreignField: '_id',
            as: 'event'
          }
        },
        {
          $project: {
            _id: 0,
            eventId: 1,
            eventType: { $arrayElemAt: ['$event.eventType', 0] },
            points: { $arrayElemAt: ['$event.points', 0] }
          }
        }
      ])
      .toArray();

    const excused = await db
      .collection('excuses')
      .aggregate([
        {
          $match: {
            email: user.email,
            approved: true
          }
        },
        {
          $lookup: {
            from: 'events',
            localField: 'eventId',
            foreignField: '_id',
            as: 'event'
          }
        },
        {
          $project: {
            _id: 0,
            eventId: 1,
            eventType: { $arrayElemAt: ['$event.eventType', 0] },
            points: { $arrayElemAt: ['$event.points', 0] }
          }
        }
      ])
      .toArray();

    return pass({
      events: attended.concat(excused)
    });
  } catch (error) {
    return fail(error);
  }
};

export const computePoints = (events) => {
  let totalPoints = {
    BRO: 0,
    PHIL: 0,
    PROF: 0,
    RUSH: 0,
    DIV: 0,
    ANY: 0
  };

  let countedHappyHour = false;

  // An event counts at most once per brother, even with both an attendance and an approved excuse for it (or
  // duplicate rows of either)
  const countedEvents = new Set();

  for (const event of events) {
    const eventKey = String(event.eventId);

    if (countedEvents.has(eventKey)) continue;

    countedEvents.add(eventKey);

    const { event_type, points } = event;

    if (event_type === 'Weekly Happy Hour' && !countedHappyHour) {
      totalPoints.BRO += 1;

      countedHappyHour = true;
    } else if (points) {
      for (const [key, value] of Object.entries(points)) {
        totalPoints[key] += parseInt(value);
      }
    }
  }

  return totalPoints;
};

export const deleteAllEvents = async () => {
  try {
    await db.collection('events').deleteMany({});
    await db.collection('attendance').deleteMany({});
    await db.collection('excuses').deleteMany({});

    return pass();
  } catch (error) {
    return fail(error);
  }
};
