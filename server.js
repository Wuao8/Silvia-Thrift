
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { createHash, timingSafeEqual } from "node:crypto";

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

app.get("/api/health", (req, res) => {
  res.json({ status: "online", service: "Silvia Thrift" });
});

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
    res.status(500).json({ error: "Errore nel recupero della dritta" });
  }
});

// =====================================
// EBAY ACCOUNT DELETION
// =====================================

const EBAY_ENDPOINT = process.env.EBAY_DELETION_ENDPOINT;
const EBAY_TOKEN = process.env.EBAY_DELETION_TOKEN;

app.get("/api/ebay/deletion", (req, res) => {
  const challengeCode = req.query.challenge_code;

  if (!challengeCode || !EBAY_ENDPOINT || !EBAY_TOKEN) {
    return res.status(400).json({ error: "Configurazione eBay incompleta" });
  }

  const challengeResponse = createHash("sha256")
    .update(challengeCode + EBAY_TOKEN + EBAY_ENDPOINT)
    .digest("hex");

  res.status(200).json({ challengeResponse });
});

// NOTA: completare la verifica della firma X-EBAY-SIGNATURE.
app.post("/api/ebay/deletion", (req, res) => {
  console.log("Notifica eBay ricevuta.");
  res.sendStatus(200);
});

// =====================================
// EBAY OAUTH
// =====================================

let ebayAccessToken = null;
let ebayTokenExpiresAt = 0;

async function getEbayToken() {
  if (ebayAccessToken && Date.now() < ebayTokenExpiresAt) {
    return ebayAccessToken;
  }

  const appId = process.env.EBAY_APP_ID;
  const certId = process.env.EBAY_CERT_ID;

  if (!appId || !certId) {
    throw new Error("Credenziali eBay mancanti");
  }

  const credentials = Buffer
    .from(`${appId}:${certId}`)
    .toString("base64");

  const response = await fetch(
    "https://api.ebay.com/identity/v1/oauth2/token",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        scope: "https://api.ebay.com/oauth/api_scope"
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("Errore OAuth eBay:", data);
    throw new Error("Autenticazione eBay non riuscita");
  }

  ebayAccessToken = data.access_token;
  ebayTokenExpiresAt = Date.now() + (data.expires_in - 120) * 1000;

  return ebayAccessToken;
}

// =====================================
// TEST KEY
// =====================================

function validTestKey(req) {
  const expected = process.env.EBAY_TEST_KEY;
  const supplied = req.headers["x-test-key"];

  if (!expected || typeof supplied !== "string") {
    return false;
  }

  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);

  return a.length === b.length && timingSafeEqual(a, b);
}

// =====================================
// FUNZIONE RICERCA EBAY
// =====================================


async function searchEbayCategory(token, categoryId, keyword) {
  const allItems = [];
  let total = 0;

  for (let offset = 0; offset < 1000; offset += 200) {
    const searchUrl = new URL(
      "https://api.ebay.com/buy/browse/v1/item_summary/search"
    );

    searchUrl.searchParams.set("q", keyword);
    searchUrl.searchParams.set("limit", "200");
    searchUrl.searchParams.set("offset", String(offset));
    searchUrl.searchParams.set("category_ids", categoryId);
    searchUrl.searchParams.set(
      "filter",
      "conditionIds:{1000},price:[..999],priceCurrency:EUR,itemLocationCountry:IT"
    );

    const response = await fetch(searchUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-EBAY-C-MARKETPLACE-ID": "EBAY_IT",
        Accept: "application/json"
      }
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        status: "error",
        errors: data.errors || [],
        received: allItems.length
      };
    }

    total = data.total || 0;

    const items = (data.itemSummaries || []).map(item => ({
      itemId: item.itemId,
      title: item.title,
      price: item.price,
      condition: item.condition,
      image: item.image?.imageUrl,
      url: item.itemWebUrl,
      brand: item.brand || null,
      seller: item.seller?.username || null,
      shipping: item.shippingOptions?.[0]?.shippingCost || null,
      location: item.itemLocation?.city || null,
      categoryId: item.categories?.[0]?.categoryId || categoryId
    }));

    allItems.push(...items);

    if (items.length < 200 || offset + 200 >= total) {
      break;
    }
  }

  const uniqueItems = [
    ...new Map(allItems.map(item => [item.itemId, item])).values()
  ];

  return {
    status: "success",
    total,
    received: uniqueItems.length,
    items: uniqueItems
  };
}

async function getEbayItemDetails(token, itemId) {
      const url = `https://api.ebay.com/buy/browse/v1/item/${encodeURIComponent(itemId)}?fieldgroups=PRODUCT`;

      const response = await fetch(url, {
        headers: {
         Authorization: `Bearer ${token}`,
         "X-EBAY-C-MARKETPLACE-ID": "EBAY_IT",
         Accept: "application/json"
        }
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          status: "error",
          errors: data.errors || []
        };
      }

      return {
        status: "success",
        itemId: data.itemId,
        title: data.title,
        price: data.price,
        condition: data.condition,
        brand: data.brand || null,
        description: data.shortDescription || data.description || null,
        aspects: data.localizedAspects || [],
        gtin: data.gtin || data.product?.gtin || [],
        image: data.image?.imageUrl,
        url: data.itemWebUrl,
        seller: data.seller?.username || null,
        shipping: data.shippingOptions || [],
        location: data.itemLocation || null,
        category: data.category
      };
    }



async function compareEbayPrices(token, item) {
  const aspects = item.aspects || [];

  const modelAspect = aspects.find(
    a => a.name?.toLowerCase() === "modello"
  );

  const searchTerm = (
    modelAspect?.value || item.title || ""
  ).trim().slice(0, 100);

  if (!searchTerm) {
    return {
      status: "error",
      message: "Modello non disponibile"
    };
  }

  const searchUrl = new URL(
    "https://api.ebay.com/buy/browse/v1/item_summary/search"
  );

  searchUrl.searchParams.set("q", searchTerm);
  searchUrl.searchParams.set("limit", "50");
  searchUrl.searchParams.set(
    "filter",
    "conditionIds:{1000},priceCurrency:EUR,itemLocationCountry:IT"
  );

  const response = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_IT",
      Accept: "application/json"
    }
  });

  const data = await response.json();

  if (!response.ok) {
    return {
      status: "error",
      errors: data.errors || []
    };
  }

    const normalize = text =>
    (text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const originalTitle = normalize(item.title);

  const comparisons = (data.itemSummaries || [])
    .filter(result => result.itemId !== item.itemId)
    .filter(result => result.price?.currency === "EUR")
    .map(result => {
      const title = normalize(result.title);

      const words = originalTitle
        .split(" ")
        .filter(word => word.length >= 3);

      const matchingWords = words.filter(word =>
        title.includes(word)
      );

      const similarity = words.length
        ? matchingWords.length / words.length
        : 0;

      return {
        itemId: result.itemId,
        title: result.title,
        price: Number(result.price.value),
        url: result.itemWebUrl,
        image: result.image?.imageUrl,
        similarity
      };
    })
    .filter(result =>
      Number.isFinite(result.price) &&
      result.similarity >= 0.6
    )
    .sort((a, b) => a.price - b.price);

  const prices = comparisons.map(result => result.price);

  const median = prices.length
    ? prices.length % 2
      ? prices[Math.floor(prices.length / 2)]
      : (
          prices[prices.length / 2 - 1] +
          prices[prices.length / 2]
        ) / 2
    : null;

  
  const purchasePrice = Number(item.price?.value);

  const reliable = comparisons.length >= 3 && median !== null;
  
  const savings = reliable
    ? median - purchasePrice
    : null;

  const discountPercent = reliable && median > 0
    ? Number(((savings / median) * 100).toFixed(2))
    : null;

  return {
    status: "success",
    searchTerm,
    totalFound: data.total || 0,
    comparableCount: comparisons.length,
    reliable,
    purchasePrice,
    referencePrice: median,
    minPrice: prices.length ? prices[0] : null,
    maxPrice: prices.length ? prices[prices.length - 1] : null,
    savings: savings !== null ? Number(savings.toFixed(2)) : null,
    discountPercent,
    comparisons
  };

}



    app.get("/api/ebay/item-details", async (req, res) => {
      if (!validTestKey(req)) {
        return res.status(401).json({ error: "Non autorizzato" });
      }

      try {
        const itemId = req.query.itemId;

        if (!itemId) {
          return res.status(400).json({ error: "itemId mancante" });
        }

        const token = await getEbayToken();
        const result = await getEbayItemDetails(token, itemId);

        res.json(result);
      } catch (error) {
        res.status(500).json({
          status: "error",
          message: error.message
        });
      }
    });



app.get("/api/ebay/compare-prices", async (req, res) => {
  if (!validTestKey(req)) {
    return res.status(401).json({ error: "Non autorizzato" });
  }

  try {
    const itemId = req.query.itemId;

    if (!itemId) {
      return res.status(400).json({ error: "itemId mancante" });
    }

    const token = await getEbayToken();
    const item = await getEbayItemDetails(token, itemId);

    if (item.status === "error") {
      return res.status(502).json(item);
    }

    const result = await compareEbayPrices(token, item);

    res.json({
      product: item.title,
      purchasePrice: item.price,
      comparison: result
    });

  } catch (error) {
    console.error("Errore confronto prezzi:", error.message);
    res.status(500).json({ error: error.message });
  }
});


   



// =====================================
// EBAY BROWSE API - TEST SEARCH
// =====================================

app.get("/api/ebay/test-search", async (req, res) => {
  if (!validTestKey(req)) {
    return res.status(401).json({ error: "Accesso non autorizzato" });
  }

  try {
    const token = await getEbayToken();

    const keyword = String(req.query.q || "orologio")
      .trim()
      .slice(0, 100);

    const result = await searchEbayCategory(token, "3265", keyword);

    if (result.status === "error") {
      return res.status(502).json(result);
    }

    res.json({
      status: "success",
      service: "eBay Browse API",
      total: result.total,
      items: result.items
    });

  } catch (error) {
    console.error("Errore Silvia eBay:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// =====================================
// RICERCA SETTORIALE - PRIMA PROVA
// =====================================

app.get("/api/ebay/sector-search", async (req, res) => {
  if (!validTestKey(req)) {
    return res.status(401).json({ error: "Accesso non autorizzato" });
  }

  try {
    const token = await getEbayToken();

    const sectors = [
      {
        name: "Informatica",
        categoryId: "58058",
        keyword: "informatica"
      }
      
    ];

    const results = [];

    for (const sector of sectors) {
      const result = await searchEbayCategory(
        token,
        sector.categoryId,
        sector.keyword
      );

      results.push({
        sector: sector.name,
        categoryId: sector.categoryId,
        ...result
      });
    }

    res.json({
      status: "success",
      service: "Silvia Thrift - ricerca settoriale",
      filters: {
        condition: "Nuovo",
        location: "Italia",
        maximumPrice: "999 EUR"
      },
      sectors: results
    });

  } catch (error) {
    console.error("Errore ricerca settoriale:", error.message);
    res.status(500).json({ error: error.message });
  }
});




app.get("/api/ebay/test-selector", async (req, res) => {
  if (!validTestKey(req)) {
    return res.status(401).json({ error: "Accesso non autorizzato" });
  }

  try {
    const token = await getEbayToken();

    const search = await searchEbayCategory(
      token,
      "58058",
      "informatica"
    );

    const candidates = (search.items || [])
      .filter(item => item.price?.currency === "EUR")
      .filter(item => Number(item.price.value) > 0)
      .filter(item => item.image && item.url)
      .slice(0, 20);

    const evaluated = [];
    

    for (const candidate of candidates) {
      const details = await getEbayItemDetails(
        token,
        candidate.itemId
      );

      if (details.status !== "success") continue;

      const comparison = await compareEbayPrices(
        token,
        details
      );

      if (
        comparison.status !== "success" ||
        !comparison.reliable ||
        comparison.comparableCount < 3 ||
        comparison.discountPercent === null ||
        comparison.discountPercent < 30
      ) {
        continue;
      }

      evaluated.push({
        title: details.title,
        purchasePrice: comparison.purchasePrice,
        referencePrice: comparison.referencePrice,
        savings: comparison.savings,
        discountPercent: comparison.discountPercent,
        comparableCount: comparison.comparableCount,
        image: details.image,
        url: details.url,
        seller: details.seller
      });
    }

    evaluated.sort(
      (a, b) => b.discountPercent - a.discountPercent
    );

    res.json({
      status: "success",
      service: "Silvia Thrift - test selector TECH",
      candidatesChecked: candidates.length,
      opportunitiesFound: evaluated.length,
      minimumDiscount: "30%",
      opportunities: evaluated
    });

  } catch (error) {
    console.error("Errore test selector:", error.message);
    res.status(500).json({ error: error.message });
  }
});



app.get("/api/ebay/run-selector", async (req, res) => {
  if (!validTestKey(req)) {
    return res.status(401).json({ error: "Accesso non autorizzato" });
  }

  try {
    const token = await getEbayToken();

    const search = await searchEbayCategory(
      token,
      "58058",
      "informatica"
    );

    const candidates = (search.items || [])
      .filter(item => item.price?.currency === "EUR")
      .filter(item => Number(item.price.value) > 0)
      .filter(item => Number(item.price.value) <= 999)
      .filter(item => item.image && item.url)
      .slice(0, 40);

    const evaluated = [];
    let rejected = 0;
    let reliableComparisons = 0;
    let validOpportunities = 0;

    for (const candidate of candidates) {
      const details = await getEbayItemDetails(
        token,
        candidate.itemId
      );

      if (details.status !== "success") {
        rejected++;
        continue;
      }

      if (details.condition !== "Nuovo") {
        rejected++;
        continue;
      }

      if (details.location?.country !== "IT") {
        rejected++;
        continue;
      }

      if (!details.image || !details.url) {
        rejected++;
        continue;
      }

      const comparison = await compareEbayPrices(
        token,
        details
      );

      if (
        comparison.status === "success" &&
        comparison.reliable &&
        comparison.comparableCount >= 3
       ){
        reliableComparisons++;
       }

      if (
        comparison.status !== "success" ||
        !comparison.reliable ||
        comparison.comparableCount < 3 ||
        comparison.discountPercent === null ||
        comparison.discountPercent < 30
      ) {
        continue;
      }
      
      validOpportunities++;
      evaluated.push({
        title: details.title,
        price: comparison.purchasePrice,
        referencePrice: comparison.referencePrice,
        savings: comparison.savings,
        discountPercent: comparison.discountPercent,
        comparableCount: comparison.comparableCount,
        image: details.image,
        url: details.url,
        seller: details.seller,
        condition: details.condition,
        location: details.location,
        date: new Date().toISOString()
      });
    }

    evaluated.sort(
      (a, b) => b.discountPercent - a.discountPercent
    );

    const dailyTip = evaluated.length > 0
      ? {
          status: "success",
          message: "Ecco la dritta di oggi!",
          ...evaluated[0]
        }
      : {
          status: "empty",
          message: "Oggi non ho trovato niente di interessante, ma sicuramente domani andrà meglio!"
        };

    const file = path.join(__dirname, "public", "daily.json");

    await writeFile(
      file,
      JSON.stringify(dailyTip, null, 2),
      "utf8"
    );

    res.json({
      status: "success",
      candidatesChecked: candidates.length,
      opportunitiesFound: evaluated.length,
      selected: evaluated.length > 0 ? dailyTip : null,
      dailyFileUpdated: true,
      diagnostics: {
        candidatesReceived: search.received,
        candidatesChecked: candidates.length,
        rejected,
        reliableComparisons,
        validOpportunities
      }
    });

  } catch (error) {
    console.error("Errore run selector:", error.message);
    res.status(500).json({ error: error.message });
  }
});



// =====================================
// CATEGORY AUDIT
// =====================================

function countLeafCategories(node, result = []) {
  if (!node) return result;

  if (node.leafCategoryTreeNode && node.category) {
    result.push({
      id: node.category.categoryId,
      name: node.category.categoryName
    });
  }

  for (const child of node.childCategoryTreeNodes || []) {
    countLeafCategories(child, result);
  }

  return result;
}

function getParentCategories(node, result = []) {
  if (!node) return result;

  const children = node.childCategoryTreeNodes || [];

  if (node.category && children.length > 0) {
    result.push({
      id: node.category.categoryId,
      name: node.category.categoryName,
      subcategories: children.length
    });
  }

  for (const child of children) {
    getParentCategories(child, result);
  }

  return result;
}

app.get("/api/ebay/category-audit", async (req, res) => {
  if (!validTestKey(req)) {
    return res.status(401).json({ error: "Accesso non autorizzato" });
  }

  try {
    const token = await getEbayToken();

    const treeResponse = await fetch(
      "https://api.ebay.com/commerce/taxonomy/v1/get_default_category_tree_id?marketplace_id=EBAY_IT",
      { headers: { Authorization: `Bearer ${token}` } }
    );

    const treeInfo = await treeResponse.json();

    if (!treeResponse.ok) {
      return res.status(treeResponse.status).json(treeInfo);
    }

    const response = await fetch(
      `https://api.ebay.com/commerce/taxonomy/v1/category_tree/${treeInfo.categoryTreeId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Accept-Encoding": "gzip"
        }
      }
    );

    const tree = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(tree);
    }

    const categories = countLeafCategories(tree.rootCategoryNode);
    const parents = getParentCategories(tree.rootCategoryNode);

    const topLevelCategories = (
      tree.rootCategoryNode.childCategoryTreeNodes || []
    ).map(node => ({
      id: node.category.categoryId,
      name: node.category.categoryName
    }));

    res.json({
      status: "success",
      marketplace: "EBAY_IT",
      topLevelCategories,
      categoryTreeId: treeInfo.categoryTreeId,
      categoryTreeVersion: treeInfo.categoryTreeVersion,
      totalLeafCategories: categories.length,
      sampleParentCategories: parents.slice(0, 40),
      sampleCategories: categories.slice(0, 30)
    });

  } catch (error) {
    console.error("Category audit:", error.message);
    res.status(500).json({
      error: "Errore durante il censimento categorie"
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
