import express from "express";
import cors from "cors";
import Groq from "groq-sdk";

const app = express();

app.use(cors());
app.use(express.json());

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});


// =========================================
// MEMORIA BREVE DI SILVIA
// =========================================

const conversations = new Map();

const MAX_MESSAGES = 16; // 8 domande + 8 risposte
const MEMORY_TTL = 30 * 60 * 1000; // 30 minuti

function getConversation(sessionId) {

  const now = Date.now();
  let conversation = conversations.get(sessionId);

  if (!conversation || now - conversation.updated > MEMORY_TTL) {

    conversation = {
      messages: [],
      updated: now
    };

    conversations.set(sessionId, conversation);
  }

  conversation.updated = now;

  return conversation;
}


/*=========================================
              SILVIA AI
=========================================*/

const SILVIA_PROMPT = `

Sei Silvia, l'assistente virtuale di MOSAIC.

PERSONALITÀ:
Sei naturale...etc etc

`;


/*=========================================
                 HOME
=========================================*/

app.get("/", (req, res) => {

  res.send("AI-Vlis backend online 🚀");

});


/*=========================================
                 CHAT
=========================================*/

app.post("/chat", async (req, res) => {

  try {

    const { message, sessionId } = req.body;

    if (!message) {

      return res.status(400).json({
        error: "Messaggio mancante"
      });

    }

    if (!sessionId) {

      return res.status(400).json({
        error: "Sessione mancante"
      });

    }


    const conversation = getConversation(sessionId);


    const messagesForGroq = [

      {
        role: "system",
        content: SILVIA_PROMPT
      },

      ...conversation.messages,

      {
        role: "user",
        content: message
      }

    ];


    const completion = await groq.chat.completions.create({

      model: "openai/gpt-oss-20b",

      temperature: 0.7,

      messages: messagesForGroq

    });


    const reply =
      completion.choices[0]?.message?.content ||
      "Mi dispiace, non sono riuscita a rispondere.";


    // Salviamo domanda e risposta nella memoria breve

    conversation.messages.push(

      {
        role: "user",
        content: message
      },

      {
        role: "assistant",
        content: reply
      }

    );


    // Manteniamo solo le ultime 8 conversazioni

    if (conversation.messages.length > MAX_MESSAGES) {

      conversation.messages =
        conversation.messages.slice(-MAX_MESSAGES);

    }

    conversation.updated = Date.now();


    res.json({
      reply
    });


  } catch (error) {

    console.error("ERRORE GROQ:", error);

    res.status(500).json({
      error: "Errore del server"
    });

  }

});


/*=========================================
                 SERVER
=========================================*/

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

  console.log(
    `AI-Vlis backend attivo sulla porta ${PORT}`
  );

});
