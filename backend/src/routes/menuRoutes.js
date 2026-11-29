import express from "express";
import { sql, getPool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { idSchema } from "../validation/common.js";

const router = express.Router();

const menuItemSchema = z.object({
  name: z.string({ error: "Name is required" }).trim().min(1, "Name is required").max(100, "Name must be 100 characters or less"),
  description: z.string().optional(),
  price: z.number({ error: "Price must be a number"}).positive("Price must be more than 0").multipleOf(0.01, "Price can only have 2 decimal places"),
  category: z.string().max(50, "Category must be 50 characters or less").optional(),
  available: z.boolean().optional(),
});

router.get("/", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT * FROM menu_items WHERE available = 1");
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});


// Admin view: every item, including ones hidden from customers
router.get("/all", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query("SELECT * FROM menu_items ORDER BY category, name");
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/", requireAuth, requireRole("admin"), validate(menuItemSchema), async (req, res) => {
  const { name, description, price, category, available } = req.body;

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("name", sql.VarChar(100), name)
      .input("description", sql.Text, description || null)
      .input("price", sql.Decimal(10, 2), price)
      .input("category", sql.VarChar(50), category || null)
      .input("available", sql.Bit, available !== false)
      .query(
        `INSERT INTO menu_items (name, description, price, category, available)
         OUTPUT INSERTED.id
         VALUES (@name, @description, @price, @category, @available)`
      );

    res.json({ message: "Menu item created", id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.patch("/:id", requireAuth, requireRole("admin"), validate(idSchema, "params"), validate(menuItemSchema), async (req, res) => {
  const { id } = req.params;
  const { name, description, price, category, available } = req.body;

  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("id", sql.Int, id)
      .input("name", sql.VarChar(100), name)
      .input("description", sql.Text, description || null)
      .input("price", sql.Decimal(10, 2), price)
      .input("category", sql.VarChar(50), category || null)
      .input("available", sql.Bit, available !== false)
      .query(
        `UPDATE menu_items
         SET name = @name,
             description = @description,
             price = @price,
             category = @category,
             available = @available
         WHERE id = @id`
      );

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Menu item not found" });
    }

    res.json({ message: "Menu item updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/:id", requireAuth, requireRole("admin"), validate(idSchema, "params"), async (req, res) => {
  const { id } = req.params;

  try {
    const pool = await getPool();
    const result = await pool.request().input("id", sql.Int, id).query(
      "DELETE FROM menu_items WHERE id = @id"
    );

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Menu item not found" });
    }

    res.json({ message: "Menu item deleted" });
  } catch (err) {
    // 547 = SQL Server foreign key error: this dish is in past orders
    if (err.number === 547) {
      return res.status(409).json({
        message: "This item is in past orders, so it can't be deleted. Mark it unavailable instead.",
      });
    }
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
