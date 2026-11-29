// The restaurant's AI assistant: Claude with tools that read the menu,
// check open tables and book reservations for the logged-in customer.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getPool } from "../config/db.js";
import {
  reservationSchema,
  createReservation,
  openTimes,
  upcomingReservations,
  SlotFullError,
  OPENING_TIME,
  LAST_BOOKING_TIME,
  MAX_PARTY_SIZE,
} from "../services/reservations.js";

const MODEL = "claude-opus-5-5";
const MAX_TOOL_ROUNDS = 8;

// Kept identical on every request (no dates or names in it), so it can be cached
const SYSTEM_PROMPT = `You are the friendly assistant for Fine Dining Restaurant, chatting with a logged-in customer on the restaurant's website.

What you can help with:
- Questions about the menu. Use the get_menu tool; only mention dishes and prices it returns.
- Checking open tables. Use check_availability before saying whether a time is free.
- Booking a table for this customer with create_reservation.
- Showing the customer's upcoming bookings with get_my_reservations.

Restaurant facts:
- Open every day from 10:00 to 22:00.
- Tables can be booked from ${OPENING_TIME} to ${LAST_BOOKING_TIME}, every 30 minutes, for 1 to ${MAX_PARTY_SIZE} guests. Larger groups should call the restaurant.
- Online orders are for pickup only; customers order from the Menu and Cart tabs, not through you.

Booking rules:
- Work out exact dates from the current date you are given (for example, "this Friday").
- Before calling create_reservation, make sure you know the date, time and number of guests, and that the customer has said yes to booking those exact details. If they already asked plainly to book a specific date, time and party size, that counts as a yes.
- If a time is full or not allowed, offer the nearest open times instead.
- After booking, tell them the reservation number and that its status starts as pending until the restaurant confirms it.

Style: short, warm replies in plain text (no markdown, no tables). Use 24-hour times like 19:00 or say "7 PM". If you can't help with something, say so and suggest calling the restaurant.`;

let client = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  return client;
}

export class AssistantNotConfiguredError extends Error {
  constructor() {
    super("The AI assistant isn't set up yet (ANTHROPIC_API_KEY is missing on the server).");
  }
}

// "Saturday, November 28, 2026, 14:05" in the server's local time zone
function nowText() {
  const now = new Date();
  const date = now.toLocaleDateString("en-CA", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return `${date} (${ymd}), ${hm}`;
}

// Tools are made per request, so they always act for the logged-in customer only
export function buildTools(userId, state) {
  const getMenu = betaZodTool({
    name: "get_menu",
    description: "Get every dish currently on the menu, with price (CAD), category and description.",
    inputSchema: z.object({}),
    run: async () => {
      const pool = await getPool();
      const result = await pool
        .request()
        .query("SELECT name, price, category, description FROM menu_items WHERE available = 1 ORDER BY category, name");
      return JSON.stringify(result.recordset);
    },
  });

  const checkAvailability = betaZodTool({
    name: "check_availability",
    description: "Check which reservation times are still open on a date. Optionally say whether one specific time is open.",
    inputSchema: z.object({
      date: z.string().describe("Date as YYYY-MM-DD"),
      time: z.string().optional().describe("Optional time to check, as HH:MM in 24-hour time"),
    }),
    run: async ({ date, time }) => {
      if (!z.iso.date().safeParse(date).success) {
        return JSON.stringify({ error: "Date must be a real date in YYYY-MM-DD format" });
      }
      const open = await openTimes(date);
      const answer = { date, open_times: open };
      if (time) answer.requested_time = { time, open: open.includes(time) };
      if (open.length === 0) answer.note = "No open times on this date (fully booked or already past).";
      return JSON.stringify(answer);
    },
  });

  const makeReservation = betaZodTool({
    name: "create_reservation",
    description: "Book a table for the current customer. Only call this once they have agreed to the exact date, time and party size.",
    inputSchema: z.object({
      date: z.string().describe("Date as YYYY-MM-DD"),
      time: z.string().describe("Time as HH:MM in 24-hour time, on the hour or half hour"),
      party_size: z.number().int().describe(`Number of guests, 1 to ${MAX_PARTY_SIZE}`),
    }),
    run: async (input) => {
      // Same rules as the booking form: real date, future, opening hours, party size
      const checked = reservationSchema.safeParse(input);
      if (!checked.success) {
        return JSON.stringify({ booked: false, problems: checked.error.issues.map((i) => i.message) });
      }
      try {
        const reservation = await createReservation(userId, checked.data);
        state.bookedReservation = reservation;
        return JSON.stringify({ booked: true, reservation });
      } catch (err) {
        if (err instanceof SlotFullError) {
          return JSON.stringify({ booked: false, problems: ["That time is fully booked"] });
        }
        throw err;
      }
    },
  });

  const myReservations = betaZodTool({
    name: "get_my_reservations",
    description: "List the current customer's upcoming reservations.",
    inputSchema: z.object({}),
    run: async () => JSON.stringify(await upcomingReservations(userId)),
  });

  return [getMenu, checkAvailability, makeReservation, myReservations];
}

/**
 * Answer one chat message.
 * history: earlier turns as [{ role: "user" | "assistant", content: "..." }]
 * Returns { reply, bookedReservation }.
 */
export async function chat({ userId, userName, message, history }) {
  const anthropic = getClient();
  if (!anthropic) throw new AssistantNotConfiguredError();

  // The API needs the conversation to start with the customer
  const firstUser = history.findIndex((m) => m.role === "user");
  const earlier = firstUser === -1 ? [] : history.slice(firstUser);

  const state = { bookedReservation: null };

  const finalMessage = await anthropic.beta.messages.toolRunner({
    model: MODEL,
    max_tokens: 16000,
    max_iterations: MAX_TOOL_ROUNDS,
    output_config: { effort: "medium" },
    // If a safety check declines, let the API retry on a suitable model by itself
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    tools: buildTools(userId, state),
    messages: [
      ...earlier,
      { role: "user", content: message },
      // Changing details go in a system message after the question, not in SYSTEM_PROMPT
      {
        role: "system",
        content: `Current date and time at the restaurant: ${nowText()}. The customer's account name is ${JSON.stringify(userName)}.`,
      },
    ],
  });

  if (finalMessage.stop_reason === "refusal") {
    return {
      reply: "Sorry, I can't help with that. I can answer menu questions or help you book a table.",
      bookedReservation: state.bookedReservation,
    };
  }

  const text = finalMessage.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

  return {
    reply: text || "Sorry, I didn't quite get that. Could you say it another way?",
    bookedReservation: state.bookedReservation,
  };
}

export { Anthropic };
