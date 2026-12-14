import { app } from "./app.js";
import { startOutboxSender } from "./outbox.js";
import { createSqsQueue } from "./queue.js";

const port = Number(process.env.PORT ?? 4000);

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

startOutboxSender(createSqsQueue());
