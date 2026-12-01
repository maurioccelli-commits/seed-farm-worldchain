import express from "express";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "seed-farm-api",
    version: "0.1.0",
    stage: "scaffold",
    note: "Game state, database, wallet verification, and token operations are not connected yet."
  });
});

const port = Number(process.env.PORT || 3001);
app.listen(port, "0.0.0.0", () => {
  console.log(`Seed Farm API listening on ${port}`);
});
