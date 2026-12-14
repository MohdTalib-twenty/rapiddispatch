import { smsText } from "./notify.js";
import { createSqsQueue } from "./queue.js";

// A separate process: reads events from the queue and "sends" the SMS by logging it
const queue = createSqsQueue();

console.log("Worker waiting for events");

while (true) {
  try {
    await queue.consume(async (event) => {
      console.log(`SMS to ${event.phone}: ${smsText(event)}`);
    });
  } catch (error) {
    console.error("Queue is not reachable, retrying in 3 seconds", error);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
