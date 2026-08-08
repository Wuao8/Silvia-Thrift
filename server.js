import express from "express";
import cors from "cors";
import Groq from "groq-sdk";

const app = express();

app.use(cors());
app.use(express.json());

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

app.get("/", (req, res) => {
  res.send("AI-Vlis backend online 🚀");
});

app.post("/chat", async (req, res) => {

  try {

    const { message } = req.body;

    if (!message) {
      return res.status(400).json({
        error: "Messaggio mancante"
      });
    }

    const completion = await groq.chat.completions.create({

      messages: [
        {
          role: "system",
          content: `
Sei Silvia, l'assistente AI di AI-Vlis.

Sei gentile, naturale e professionale.
Aiuti i visitatori a capire i servizi di AI-Vlis.
Rispondi in italiano.
Se non conosci una risposta, dillo chiaramente senza inventare informazioni.
          `
        },
        {
          role: "user",
          content: message
        }
      ],

      model: "llama-3.1-8b-instant",

      temperature: 0.7

    });

    const reply =
      completion.choices[0]?.message?.content ||
      "Mi dispiace, non sono riuscita a rispondere.";

    res.json({ reply });

  } catch (error) {

    console.error("ERRORE GROQ:", error);

    res.status(500).json({
      error: "Errore del server"
    });

  }

});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`AI-Vlis backend attivo sulla porta ${PORT}`);
});
