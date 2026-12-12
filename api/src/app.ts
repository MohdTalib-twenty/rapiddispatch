import express from "express";
import { ambulancesRouter } from "./routes/ambulances.js";

export const app = express();

app.use(express.json()); // reads JSON request bodies into req.body
app.use("/ambulances", ambulancesRouter);
