
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// =====================================
// SILVIA THRIFT
// =====================================

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Stato del server
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    service: "Silvia Thrift"
  });
});

// Dritta del giorno
app.get("/api/today", async (req, res) => {
  try {
    const file = path.join(__dirname, "public", "daily.json");
    const data = await readFile(file, "utf8");

    res.json(JSON.parse(data));

  } catch (error) {
    if (error.code === "ENOENT") {
      return res.json({
        status: "empty",
        message: "Oggi non ho trovato niente di interessante, ma sicuramente domani andrà meglio!"
      });
    }

    console.error(error);
    res.status(500).json({
      error: "Errore nel recupero della dritta"
    });
  }
});

// =====================================
// SERVER
// =====================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Silvia Thrift online sulla porta ${PORT}`);
});
