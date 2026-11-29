import express from "express";
import { sql, getPool } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { chat, AssistantNotConfiguredError, Anthropic } from "../ai/assistant.js";

const router = express.Router();

const chatSchema = z.object({
  message: z
    .string({ error: "Message is required" })
    .trim()
    .min(1, "Message is required")
    .max(1000, "Message must be 1000 characters or less"),
  // Earlier turns of this conversation, so the assistant remembers context
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      })
    )
    .max(20, "Conversation is too long; please start a new one")
    .default([]),
});

// The customer's three most-ordered dishes that are still on the menu
router.get("/recommendations", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("userId", sql.Int, req.user.id)
      .query(
        // Add up quantities first, then join the dish details
        // (SQL Server can't GROUP BY a TEXT column like description)
        `SELECT TOP (3) mi.id, mi.name, mi.price, mi.category, mi.description, fav.times_ordered
         FROM (
           SELECT oi.menu_item_id, SUM(oi.quantity) AS times_ordered
           FROM orders o
           JOIN order_items oi ON o.id = oi.order_id
           WHERE o.user_id = @userId
           GROUP BY oi.menu_item_id
         ) fav
         JOIN menu_items mi ON mi.id = fav.menu_item_id
         WHERE mi.available = 1
         ORDER BY fav.times_ordered DESC, mi.name`
      );

    res.json({
      message: "Your favourites",
      basedOn: result.recordset,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/chat", requireAuth, validate(chatSchema), async (req, res) => {
  try {
    const pool = await getPool();
    const userResult = await pool
      .request()
      .input("id", sql.Int, req.user.id)
      .query("SELECT name FROM users WHERE id = @id");

    const result = await chat({
      userId: req.user.id,
      userName: userResult.recordset[0]?.name || "Customer",
      message: req.body.message,
      history: req.body.history,
    });

    res.json(result);
  } catch (err) {
    if (err instanceof AssistantNotConfiguredError) {
      return res.status(503).json({ message: err.message });
    }
    // Most specific first, so each kind of failure gets a useful message
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("Claude API key rejected:", err.message);
      return res.status(503).json({ message: "The AI assistant's API key isn't valid. Please tell the restaurant." });
    }
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ message: "The assistant is busy right now. Please try again in a minute." });
    }
    if (err instanceof Anthropic.APIError) {
      console.error(`Claude API error ${err.status}:`, err.message);
      return res.status(502).json({ message: "The assistant couldn't answer right now. Please try again." });
    }
    console.error("CHAT error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
