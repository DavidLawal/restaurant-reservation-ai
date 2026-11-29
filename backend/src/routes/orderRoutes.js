import express from "express";
import { sql, getPool } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { z } from "zod";
import { validate } from "../middleware/validate.js";
import { idSchema } from "../validation/common.js";

const router = express.Router();

export const ORDER_STATUSES = ["pending", "preparing", "ready", "delivered", "cancelled"];

const orderSchema = z.object({
  items: z
    .array(
      z.object({
        menu_item_id: z
          .number({ error: "Menu item id must be a number" })
          .int("Menu item id must be a whole number")
          .positive("Menu item id must be positive"),
        quantity: z
          .number({ error: "Quantity must be a number" })
          .int("Quantity must be a whole number")
          .min(1, "Quantity must be at least 1")
          .max(20, "Quantity can't be more than 20"),
      }),
      { error: "Order items are required" }
    )
    .min(1, "An order needs at least one item")
    .max(50, "An order can't have more than 50 items"),
});

const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, {
    error: `Status must be one of: ${ORDER_STATUSES.join(", ")}`,
  }),
});


router.get("/", requireAuth, async (req, res) => {
  try {
    const pool = await getPool();

    const isAdmin = req.user.role === "admin";
    const where = isAdmin ? "" : "WHERE o.user_id = @userId";

    // Two queries in one round trip: the orders, then every line of those orders
    const request = pool.request();
    if (!isAdmin) request.input("userId", sql.Int, req.user.id);

    const result = await request.query(
      `SELECT o.*, u.name AS customer_name
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ${where}
       ORDER BY o.created_at DESC;

       SELECT oi.*, mi.name
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN menu_items mi ON mi.id = oi.menu_item_id
       ${where};`
    );

    const [orders, lines] = result.recordsets;
    res.json(
      orders.map((order) => ({
        ...order,
        items: lines.filter((line) => line.order_id === order.id),
      }))
    );
  } catch (err) {
    console.error("GET /orders error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.post("/", requireAuth, validate(orderSchema), async (req, res) => {
  const { items } = req.body;
  let transaction;

  try {
    const pool = await getPool();
    transaction = new sql.Transaction(pool);

    await transaction.begin();

    let totalPrice = 0;
    const prices = new Map();

    for (const item of items) {
      const { menu_item_id, quantity } = item;

      const priceResult = await transaction
        .request()
        .input("id", sql.Int, menu_item_id)
        .query(
          "SELECT price, available FROM menu_items WHERE id = @id"
        );

      if (priceResult.recordset.length === 0) {
        await transaction.rollback();
        return res
          .status(400)
          .json({ message: `Menu item ${menu_item_id} not found` });
      }

      const menuItem = priceResult.recordset[0];

      if (!menuItem.available) {
        await transaction.rollback();
        return res
          .status(400)
          .json({ message: `Menu item ${menu_item_id} not available` });
      }

      prices.set(menu_item_id, menuItem.price);
      totalPrice += Number(menuItem.price) * quantity;
    }

    // Round to cents so floating-point maths can't leave 23.990000000000002
    totalPrice = Math.round(totalPrice * 100) / 100;

    const orderResult = await transaction
      .request()
      .input("userId", sql.Int, req.user.id)
      .input("totalPrice", sql.Decimal(10, 2), totalPrice)
      .query(
        "INSERT INTO orders (user_id, total_price, status) " +
          "OUTPUT INSERTED.id " +
          "VALUES (@userId, @totalPrice, 'pending')"
      );

    const orderId = orderResult.recordset[0].id;

    for (const item of items) {
      const { menu_item_id, quantity } = item;
      const price = prices.get(menu_item_id);

      await transaction
        .request()
        .input("orderId", sql.Int, orderId)
        .input("menuItemId", sql.Int, menu_item_id)
        .input("quantity", sql.Int, quantity)
        .input("priceEach", sql.Decimal(10, 2), price)
        .query(
          "INSERT INTO order_items " +
            "(order_id, menu_item_id, quantity, price_each) " +
            "VALUES (@orderId, @menuItemId, @quantity, @priceEach)"
        );
    }

    await transaction.commit();

    res.json({
      message: "Order created",
      orderId,
      totalPrice,
    });
  } catch (err) {
    // If something failed halfway, undo the half-saved order
    if (transaction) {
      try { await transaction.rollback(); } catch { /* already rolled back or never started */ }
    }
    console.error("POST /orders error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.get("/:id", requireAuth, validate(idSchema, "params"), async (req, res) => {
  try {
    const pool = await getPool();

    const orderResult = await pool
      .request()
      .input("id", sql.Int, req.params.id)
      .query("SELECT * FROM orders WHERE id = @id");

    if (orderResult.recordset.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const order = orderResult.recordset[0];

    if (req.user.role !== "admin" && order.user_id !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const itemsResult = await pool
      .request()
      .input("id", sql.Int, req.params.id)
      .query("SELECT * FROM order_items WHERE order_id = @id");

    res.json({
      ...order,
      items: itemsResult.recordset,
    });
  } catch (err) {
    console.error("GET /orders/:id error:", err);
    res.status(500).json({ message: "Server error" });
  }
});


router.patch("/:id", requireAuth, requireRole("admin"), validate(idSchema, "params"), validate(orderStatusSchema), async (req, res) => {
  const { status } = req.body;

  try {
    const pool = await getPool();

    const result = await pool
      .request()
      .input("id", sql.Int, req.params.id)
      .input("status", sql.VarChar(20), status)
      .query(
        "UPDATE orders SET status = @status WHERE id = @id"
      );

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.json({ message: "Order status updated" });
  } catch (err) {
    console.error("PATCH /orders/:id error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

router.delete("/:id", requireAuth, validate(idSchema, "params"), async (req, res) => {
  try {
    const pool = await getPool();

    const orderResult = await pool
      .request()
      .input("id", sql.Int, req.params.id)
      .query("SELECT * FROM orders WHERE id = @id");

    if (orderResult.recordset.length === 0) {
      return res.status(404).json({ message: "Order not found" });
    }

    const order = orderResult.recordset[0];

    if (req.user.role !== "admin" && order.user_id !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    await pool
      .request()
      .input("id", sql.Int, req.params.id)
      .query(
        "DELETE FROM order_items WHERE order_id = @id; " +
          "DELETE FROM orders WHERE id = @id;"
      );

    res.json({ message: "Order deleted" });
  } catch (err) {
    console.error("DELETE /orders/:id error:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
