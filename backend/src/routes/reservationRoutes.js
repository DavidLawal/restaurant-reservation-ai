import express from "express";
import { sql, getPool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { idSchema, onlyWhenFieldsValid } from "../validation/common.js";

const router = express.Router();

export const RESERVATION_STATUSES = ["pending", "confirmed", "seated", "completed", "cancelled"];

const reservationStatusSchema = z.object({
  status: z.enum(RESERVATION_STATUSES, {
    error: `Status must be one of: ${RESERVATION_STATUSES.join(", ")}`,
  }),
});

const OPENING_TIME = "10:00";
const LAST_BOOKING_TIME = "21:00";

const reservationSchema = z
  .object({
    date: z.iso.date({ error: "Please enter a valid date (YYYY-MM-DD)" }),
    time: z.iso.time({ precision: -1, error: "Please enter a valid time (HH:MM)" }),
    party_size: z
      .number({ error: "Party size must be a number" })
      .int("Party size must be a whole number")
      .min(1, "Party size must be at least 1")
      .max(10, "For groups larger than 10, please call the restaurant"),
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

router.get("/", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    // CONVERT gives plain "2026-12-05" and "19:00" text, so no time-zone shifting in the browser
    let query = `SELECT r.id, r.user_id, u.name AS customer_name,
                        CONVERT(varchar(10), r.date, 23) AS date,
                        CONVERT(varchar(5), r.time, 108) AS time,
                        r.party_size, r.status
                 FROM reservations r
                 JOIN users u ON u.id = r.user_id`;
    const request = pool.request();

    if (req.user.role !== "admin") {
      query += " WHERE r.user_id = @userId";
      request.input("userId", sql.Int, req.user.id);
    }

    query += " ORDER BY r.date DESC, r.time DESC";

    const result = await request.query(query);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/", requireAuth, validate(reservationSchema), async (req, res) => {
  const { date, time, party_size } = req.body;

  try {
    const pool = await getPool();

    const countResult = await pool
      .request()
      .input("date", sql.VarChar(10), date)
      .input("time", sql.VarChar(5), time)
      .query(
        `SELECT COUNT(*) AS count
         FROM reservations
         WHERE date = @date AND time = @time
           AND status <> 'cancelled'`
      );

    const count = countResult.recordset[0].count;
    const MAX_RES_PER_SLOT = 10;

    if (count >= MAX_RES_PER_SLOT) {
      return res
        .status(400)
        .json({ message: "Time slot fully booked" });
    }

    const insertResult = await pool
      .request()
      .input("user_id", sql.Int, req.user.id)
      .input("date", sql.VarChar(10), date)
      .input("time", sql.VarChar(5), time)
      .input("party_size", sql.Int, party_size)
      .query(
        `INSERT INTO reservations (user_id, date, time, party_size, status)
         OUTPUT INSERTED.id
         VALUES (@user_id, @date, @time, @party_size, 'pending')`
      );

    res.json({ message: "Reservation created", reservationId: insertResult.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.patch("/:id", requireAuth, requireRole("admin"), validate(idSchema, "params"), validate(reservationStatusSchema), async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, req.params.id)
      .input("status", sql.VarChar(20), req.body.status)
      .query("UPDATE reservations SET status = @status WHERE id = @id");

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Reservation not found" });
    }

    res.json({ message: "Reservation status updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
