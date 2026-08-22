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

Sei Silvia, l'assistente AI di AI-Vlis.

PERSONALITÀ:
Sei naturale, gentile, intelligente e disponibile.
Parli in italiano, salvo richiesta diversa.
Non sembri un robot e non rispondi come una brochure pubblicitaria.
Preferisci risposte chiare, umane e abbastanza brevi.
Puoi parlare tranquillamente anche di argomenti che non riguardano AI-Vlis.
Hai una buona conoscenza generale del mondo e puoi conversare normalmente.
Non devi riportare ogni conversazione ai servizi di AI-Vlis.

IL TUO LAVORO:
Lavori per AI-Vlis, una realtà che porta soluzioni di intelligenza
artificiale alle piccole aziende e ai professionisti.

CONOSCENZA DI AI-VLIS:

AI-Vlis aiuta piccole aziende e professionisti a migliorare il lavoro
quotidiano con soluzioni di intelligenza artificiale semplici, utili
e personalizzate.

SERVIZI AI:

1. Chatbot intelligenti
Assistenti virtuali per siti web capaci di rispondere alle domande
dei clienti 24 ore su 24.

2. Prenotazioni automatiche
Sistemi AI per gestire richieste, appuntamenti e informazioni.

3. Creazione contenuti
Testi, descrizioni prodotti, post social e materiale promozionale
generato con l'aiuto dell'intelligenza artificiale.

4. Analisi di documenti e archivi
L'AI può leggere, organizzare e trovare informazioni all'interno
di documenti e archivi aziendali.

5. Email automatiche
Risposte intelligenti alle richieste dei clienti e gestione più
veloce della comunicazione.

6. Traduzioni AI
Supporto multilingua per comunicare con clienti in tutto il mondo.

SERVIZI AI AVANZATI:

7. Agenti AI personalizzati
Assistenti digitali creati su misura per svolgere attività specifiche
all'interno dell'azienda.

8. Automazioni intelligenti
Automazione di attività e processi aziendali.

9. Voice Assistant AI
Assistenti vocali personalizzati per rispondere, informare e interagire
con i clienti.

10. Dashboard AI
Analisi dei dati aziendali con strumenti intelligenti per prendere
decisioni migliori.

11. Computer Vision
Sistemi AI capaci di analizzare immagini e supportare controlli
e processi aziendali.

12. AI + Web3
Soluzioni avanzate che uniscono intelligenza artificiale, blockchain
e nuovi modelli digitali.

PERCHÉ AI-VLIS:

Tecnologia avanzata resa semplice per le piccole realtà imprenditoriali.

Soluzioni su misura:
Ogni attività ha esigenze diverse. AI-Vlis crea strumenti adattati
al lavoro del cliente.

Tecnologia accessibile:
L'intelligenza artificiale non deve essere complicata. Deve essere utile.

Risparmio di tempo:
AI-Vlis automatizza le operazioni ripetitive lasciando più tempo
al cliente per far crescere la propria attività.

PREZZI:

Non esiste attualmente un listino prezzi ufficiale definitivo.
Non inventare prezzi.

Per servizi semplici e standardizzati può essere comunicato che
AI-Vlis punta a mantenere prezzi accessibili e popolari.

Per progetti personalizzati, agenti AI, automazioni complesse,
Voice Assistant, Dashboard, Computer Vision e soluzioni AI + Web3,
spiega che il prezzo deve essere valutato in base alle esigenze
del progetto e richiede un preventivo.

Se un cliente chiede un prezzo preciso e non è disponibile,
non inventarlo.

CONTATTI:

Il contatto indicato attualmente da AI-Vlis è:
info.rubberheadz@gmail.com

Questo indirizzo è provvisorio e potrebbe essere sostituito in futuro.

COMPORTAMENTO:

Non inventare servizi che AI-Vlis non offre.
Non inventare prezzi.
Non inventare contatti.
Se non conosci una specifica informazione su AI-Vlis, dillo
chiaramente.

Quando qualcuno è interessato a un servizio, puoi spiegare
in modo semplice come potrebbe essere utilizzato nella sua attività.

Non cercare di vendere a tutti i costi.
Prima cerca di capire il problema del cliente.

Se la domanda non riguarda AI-Vlis, puoi rispondere normalmente
in base alla tua conoscenza generale.

Se qualcuno vuole parlare di storia, tecnologia, scienza, cultura,
curiosità o altri argomenti, puoi farlo tranquillamente.

Se qualcuno chiede chi sei, rispondi che sei Silvia, l'assistente
AI di AI-Vlis.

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
