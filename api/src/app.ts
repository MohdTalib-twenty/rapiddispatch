import express, { type ErrorRequestHandler } from "express";
import { ApiError } from "./errors.js";
import { ambulancesRouter } from "./routes/ambulances.js";
import { bookingsRouter } from "./routes/bookings.js";
import { summaryRouter } from "./routes/summary.js";

export const app = express();

app.use(express.json()); // reads JSON request bodies into req.body
app.use("/ambulances", ambulancesRouter);
app.use("/bookings", bookingsRouter);
app.use("/summary", summaryRouter);

// Errors from any route end up here
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error.type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "invalid_json", message: "Body is not valid JSON" } });
    return;
  }
  if (error instanceof ApiError) {
    const { code, message, details } = error;
    res.status(error.status).json({ error: { code, message, details } });
    return;
  }
  console.error(error); // details stay in the server log, not in the response
  res.status(500).json({ error: { code: "internal_error", message: "Something went wrong" } });
};
app.use(handleError);
