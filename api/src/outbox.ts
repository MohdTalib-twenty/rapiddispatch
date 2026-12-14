import { withTransaction } from "./db.js";
import type { EventQueue } from "./queue.js";

// Sends saved events to the queue. If sending fails, the transaction rolls back
// and the event is tried again, so an event is never lost (but may be sent twice).
export async function sendPendingEvents(queue: EventQueue): Promise<void> {
  await withTransaction(async (client) => {
    const pending = await client.query(
      `SELECT id, payload FROM outbox WHERE sent_at IS NULL
       ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED`,
    );
    for (const row of pending.rows) {
      await queue.publish(row.payload);
      await client.query("UPDATE outbox SET sent_at = now() WHERE id = $1", [row.id]);
    }
  });
}

export function startOutboxSender(queue: EventQueue): void {
  const run = async () => {
    try {
      await sendPendingEvents(queue);
    } catch (error) {
      console.error("Could not send events, will retry", error);
    }
    setTimeout(run, 1000); // schedule the next run only after this one has finished
  };
  void run();
}
