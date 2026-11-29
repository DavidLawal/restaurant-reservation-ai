import express from "express";
import { sql, getPool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { idSchema, onlyWhenFieldsValid } from "../validation/common.js";

const eventSchema = z
   .object({
      title: z.string({error: "Title is required"}).trim().min(1, "Title is required").max(100, "Title must be 100 characters or less"),
      description: z.string().optional(),
      event_date: z.iso.datetime({local: true, error: "Please enter a valid date and time"}),
      capacity: z.number({error: "Capacity must be a number"}).int("Capacity must be a whole number").min(1, "Capacity must be at least 1"),
      available_seats: z.number({ error: "Available seats must be a number" }).int("Available seats must be a whole number").min(0, "Available seats can't be negative"),
   })
    .refine((data) => data.available_seats <= data.capacity, {
        message: "Available seats can't be more than capacity",
        path: ["available_seats"],
        ...onlyWhenFieldsValid,
   });

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT * FROM events ORDER BY event_date ASC");
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/:id", validate(idSchema, "params"), async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, id)
      .query("SELECT * FROM events WHERE id = @id");

    if (result.recordset.length === 0) {
      return res.status(404).json({ message: "Event not found" });
    }

    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/", requireAuth, requireRole("admin"), validate(eventSchema), async (req, res) => {
  const { title, description, event_date, capacity, available_seats } = req.body;

  try {
    const pool = await getPool();
    await pool
      .request()
      .input("title", sql.VarChar(100), title)
      .input("description", sql.Text, description || null)
      .input("event_date", sql.DateTime, event_date)
      .input("capacity", sql.Int, capacity)
      .input("available_seats", sql.Int, available_seats)
      .query(
        `INSERT INTO events (title, description, event_date, capacity, available_seats)
         VALUES (@title, @description, @event_date, @capacity, @available_seats)`
      );

    res.json({ message: "Event created successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.patch("/:id", requireAuth, requireRole("admin"), validate(idSchema, "params"), validate(eventSchema), async (req, res) => {
  const { id } = req.params;
  const { title, description, event_date, capacity, available_seats } = req.body;

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, id)
      .input("title", sql.VarChar(100), title)
      .input("description", sql.Text, description || null)
      .input("event_date", sql.DateTime, event_date)
      .input("capacity", sql.Int, capacity)
      .input("available_seats", sql.Int, available_seats)
      .query(
        `UPDATE events
         SET title = @title,
             description = @description,
             event_date = @event_date,
             capacity = @capacity,
             available_seats = @available_seats
         WHERE id = @id`
      );

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Event not found" });
    }

    res.json({ message: "Event updated successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/:id", requireAuth, requireRole("admin"), validate(idSchema, "params"), async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input("id", sql.Int, id)
      .query("DELETE FROM events WHERE id = @id");

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Event not found" });
    }

    res.json({ message: "Event deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
