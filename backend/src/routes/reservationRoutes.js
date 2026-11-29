import express from "express";
import { sql, getPool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { idSchema } from "../validation/common.js";
import { reservationSchema, createReservation, SlotFullError } from "../services/reservations.js";

const router = express.Router();

export const RESERVATION_STATUSES = ["pending", "confirmed", "seated", "completed", "cancelled"];

const reservationStatusSchema = z.object({
  status: z.enum(RESERVATION_STATUSES, {
    error: `Status must be one of: ${RESERVATION_STATUSES.join(", ")}`,
  }),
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
  try {
    const reservation = await createReservation(req.user.id, req.body);
    res.json({ message: "Reservation created", reservationId: reservation.id });
  } catch (err) {
    if (err instanceof SlotFullError) {
      return res.status(409).json({ message: "Time slot fully booked" });
    }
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
