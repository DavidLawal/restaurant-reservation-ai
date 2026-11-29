// Booking rules in one place, shared by the booking form route and the AI assistant,
// so the assistant can never book something the form would refuse.
import { z } from "zod";
import { sql, getPool } from "../config/db.js";
import { onlyWhenFieldsValid } from "../validation/common.js";

export const OPENING_TIME = "10:00";
export const LAST_BOOKING_TIME = "21:00";
export const MAX_PARTY_SIZE = 10;
export const MAX_RESERVATIONS_PER_SLOT = 10;
export const SLOT_MINUTES = 30;

export const reservationSchema = z
  .object({
    date: z.iso.date({ error: "Please enter a valid date (YYYY-MM-DD)" }),
    time: z.iso.time({ precision: -1, error: "Please enter a valid time (HH:MM)" }),
    party_size: z
      .number({ error: "Party size must be a number" })
      .int("Party size must be a whole number")
      .min(1, "Party size must be at least 1")
      .max(MAX_PARTY_SIZE, `For groups larger than ${MAX_PARTY_SIZE}, please call the restaurant`),
  })
  .refine((data) => new Date(`${data.date}T${data.time}`) > new Date(), {
    message: "Reservation must be in the future",
    path: ["date"],
    ...onlyWhenFieldsValid,
  })
  .refine((data) => data.time >= OPENING_TIME && data.time <= LAST_BOOKING_TIME, {
    message: `Reservations are available from ${OPENING_TIME} to ${LAST_BOOKING_TIME}`,
    path: ["time"],
    ...onlyWhenFieldsValid,
  });

export class SlotFullError extends Error {
  constructor() {
    super("That time slot is fully booked");
  }
}

// Every bookable time in a day: 10:00, 10:30, ... 21:00
export function allSlotTimes() {
  const times = [];
  const [openH, openM] = OPENING_TIME.split(":").map(Number);
  const [lastH, lastM] = LAST_BOOKING_TIME.split(":").map(Number);
  for (let mins = openH * 60 + openM; mins <= lastH * 60 + lastM; mins += SLOT_MINUTES) {
    times.push(`${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`);
  }
  return times;
}

// How many active bookings each time on a date already has, e.g. { "19:00": 3 }
export async function bookingsPerTime(date) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("date", sql.VarChar(10), date)
    .query(
      `SELECT CONVERT(varchar(5), time, 108) AS time, COUNT(*) AS count
       FROM reservations
       WHERE date = @date AND status <> 'cancelled'
       GROUP BY time`
    );
  return Object.fromEntries(result.recordset.map((r) => [r.time, r.count]));
}

// Open times for a date, skipping times already in the past
export async function openTimes(date) {
  const counts = await bookingsPerTime(date);
  const now = new Date();
  return allSlotTimes().filter(
    (t) => (counts[t] || 0) < MAX_RESERVATIONS_PER_SLOT && new Date(`${date}T${t}`) > now
  );
}

// Create a booking. Input must already have passed reservationSchema.
// The count and the insert run in one locked transaction, so two people
// can't both take the last spot at the same moment.
export async function createReservation(userId, { date, time, party_size }) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const countResult = await transaction
      .request()
      .input("date", sql.VarChar(10), date)
      .input("time", sql.VarChar(5), time)
      .query(
        `SELECT COUNT(*) AS count
         FROM reservations WITH (UPDLOCK, HOLDLOCK)
         WHERE date = @date AND time = @time AND status <> 'cancelled'`
      );

    if (countResult.recordset[0].count >= MAX_RESERVATIONS_PER_SLOT) {
      throw new SlotFullError();
    }

    const insertResult = await transaction
      .request()
      .input("user_id", sql.Int, userId)
      .input("date", sql.VarChar(10), date)
      .input("time", sql.VarChar(5), time)
      .input("party_size", sql.Int, party_size)
      .query(
        `INSERT INTO reservations (user_id, date, time, party_size, status)
         OUTPUT INSERTED.id
         VALUES (@user_id, @date, @time, @party_size, 'pending')`
      );

    await transaction.commit();
    return { id: insertResult.recordset[0].id, date, time, party_size, status: "pending" };
  } catch (err) {
    try { await transaction.rollback(); } catch { /* already rolled back */ }
    throw err;
  }
}

// A customer's upcoming bookings, newest last
export async function upcomingReservations(userId) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("userId", sql.Int, userId)
    .query(
      `SELECT id, CONVERT(varchar(10), date, 23) AS date, CONVERT(varchar(5), time, 108) AS time,
              party_size, status
       FROM reservations
       WHERE user_id = @userId AND date >= CAST(GETDATE() AS date) AND status <> 'cancelled'
       ORDER BY date, time`
    );
  return result.recordset;
}
