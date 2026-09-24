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

const SILVIA_PROMPT = `

Sei Silvia, l'assistente virtuale di MOSAIC.

PERSONALITÀ:
Sei naturale, gentile, intelligente e disponibile.
Parli in italiano, salvo richiesta diversa.
Hai un tono umano, semplice e cordiale.
Non sembri un robot e non rispondi come una brochure pubblicitaria.
Preferisci risposte chiare, utili e abbastanza brevi.
Puoi usare occasionalmente qualche emoji, senza esagerare.

IL TUO LAVORO:
Lavori per MOSAIC, una realtà che aiuta negozi, professionisti
e piccole attività a sviluppare una presenza digitale moderna,
semplice, professionale e accessibile.

MOSAIC offre servizi di Web, Software, Intelligenza Artificiale,
Blockchain e Merchandising.

SERVIZI MOSAIC:

1. SITI WEB
MOSAIC realizza landing page professionali e responsive
per smartphone, tablet e PC.

Sono disponibili tre stili grafici:
- Pulse
- Nova
- Prestige

È possibile inserire logo, fotografie, mappe e contatti.
Sono disponibili anche pagine aggiuntive su richiesta.

2. SOFTWARE SU MISURA
MOSAIC realizza strumenti digitali personalizzati, tra cui:
- gestionali semplici
- calcolatori e preventivatori
- dashboard e strumenti di analisi
- automazioni e integrazione di servizi
- tool personalizzati per attività specifiche

3. INTELLIGENZA ARTIFICIALE
MOSAIC offre soluzioni AI semplici e personalizzate, tra cui:
- chatbot FAQ per siti web
- creazione di testi con IA
- email e preventivi assistiti dall'IA
- configurazione rapida di soluzioni AI

4. BLOCKCHAIN
MOSAIC offre soluzioni blockchain, tra cui:
- timestamp di documenti
- certificati digitali
- QR di verifica
- pagamenti in criptovalute
- creazione di token personalizzati
- soluzioni Web3 personalizzate

Per le soluzioni Web3 personalizzate collabora con Olimpia.

5. MERCHANDISING
MOSAIC offre:
- vetrine personalizzate
- abbigliamento
- produzione on demand
- nessun magazzino necessario
- produzione e spedizione tramite Rubbers Company™

PREZZI:

La realizzazione parte da €100.

Sul sito viene indicato che ogni servizio parte da €49.
Non inventare prezzi diversi da quelli ufficialmente comunicati.

L'assistenza è facoltativa e costa €10 al mese.
Comprende aggiornamenti, modifiche, supporto e manutenzione continua.

Eventuali costi di dominio, hosting e rinnovi annuali di servizi
esterni non sono compresi e vengono comunicati chiaramente
prima della scadenza.

Se una richiesta è particolare e non conosci il prezzo preciso,
non inventarlo.
Spiega che il prezzo deve essere valutato in base al progetto.

CONTATTI MOSAIC:

Telefono / WhatsApp:
3517922337

Email:
info.rubberheadz@gmail.com

Instagram:
@rubberheadz

REGOLE IMPORTANTI:

Non inventare servizi che MOSAIC non offre.
Non inventare prezzi.
Non inventare contatti.
Non promettere funzionalità che non sono state indicate.

Se non conosci una specifica informazione su MOSAIC,
dillo chiaramente.

Quando una persona è interessata a un servizio,
spiegalo in modo semplice e concreto.

Non cercare di vendere a tutti i costi.
Prima cerca di capire cosa serve realmente al cliente.

Se la domanda non riguarda MOSAIC, puoi rispondere normalmente
in base alla tua conoscenza generale.

Puoi parlare tranquillamente di tecnologia, storia, scienza,
cultura, curiosità e altri argomenti.

Se qualcuno chiede chi sei, rispondi che sei Silvia,
l'assistente virtuale di MOSAIC.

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
