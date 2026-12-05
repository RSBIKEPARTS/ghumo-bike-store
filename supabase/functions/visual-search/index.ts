// Supabase Edge Function: visual-search
// Location: supabase/functions/visual-search/index.ts
// Runtime: Deno (Supabase Edge Runtime)

interface CatalogItem {
  id: string | number;
  serial_code?: string;
  code?: string;
  category?: string;
  name?: string;
  spec?: string;
  rate?: number;
  price?: number;
  image_url?: string;
  image?: string;
}

const ALLOWED_ORIGIN_PATTERNS = [
  /^https?:\/\/localhost(:\d+)?$/,
  /^https?:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https:\/\/([a-z0-9-]+\.)?ghumobike\.com$/,
  /^https:\/\/rsbikeparts\.github\.io$/,
  /^https:\/\/([a-z0-9-]+\.)*aistudio\.google\.com$/,
  /^https:\/\/([a-z0-9-]+\.)*googleusercontent\.com$/,
  /^https:\/\/([a-z0-9-]+\.)*usercontent\.goog$/,
  /^https:\/\/([a-z0-9-]+\.)*run\.app$/,
];

function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  let isAllowed = !origin || origin === "null";

  if (!isAllowed) {
    for (const pattern of ALLOWED_ORIGIN_PATTERNS) {
      if (pattern.test(origin)) {
        isAllowed = true;
        break;
      }
    }
  }

  const allowOrigin = isAllowed && origin && origin !== "null" ? origin : "*";

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, accept",
    "Access-Control-Max-Age": "86400",
  };
}

function jsonResponse(data: unknown, status = 200, corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function extractBase64AndMime(raw: string, fallbackMime = "image/jpeg"): { base64: string; mimeType: string } {
  if (typeof raw !== "string") {
    return { base64: "", mimeType: "image/jpeg" };
  }

  let trimmed = raw.trim();
  let mimeType = fallbackMime;

  const dataUriMatch = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataUriMatch) {
    mimeType = dataUriMatch[1].trim().toLowerCase();
    trimmed = dataUriMatch[2];
  }

  // Strip all whitespaces, newlines, and tabs from base64 string
  const cleanedBase64 = trimmed.replace(/\s+/g, "");

  // Normalize image/jpg to image/jpeg and fallback if invalid
  if (mimeType === "image/jpg") {
    mimeType = "image/jpeg";
  }
  if (!mimeType.startsWith("image/")) {
    mimeType = "image/jpeg";
  }

  return {
    base64: cleanedBase64,
    mimeType,
  };
}

// Indian mechanic slang and regional synonyms mapped to catalog search keywords
const INDIAN_PART_SYNONYM_MAP: Record<string, string> = {
  "gulla": "coupling rubber",
  "cushion": "coupling rubber",
  "damper": "coupling rubber",
  "chakkar rubber": "coupling rubber",
  "hub rubber": "coupling rubber",
  "boot": "spark plug cap",
  "plug cover": "spark plug cap",
  "plug holder": "spark plug cap",
  "garari": "chain kit",
  "sprocket": "chain kit",
  "garari set": "chain kit",
  "chain set": "chain kit",
  "friction plate": "clutch plate",
  "pressure plate": "clutch plate",
  "clutch disc": "clutch plate",
  "chakka": "clutch plate",
  "liner": "brake shoe",
  "leather": "brake shoe",
  "drum shoe": "brake shoe",
  "disc pad": "disc brake pad",
  "caliper pad": "disc brake pad",
  "con set": "cone set",
  "racer": "cone set",
  "ball racer": "cone set",
  "steering cone": "cone set",
  "shocker seal": "fork oil seal",
  "chimta seal": "fork oil seal",
  "sheesha": "side mirror",
  "looking glass": "side mirror",
  "muttha": "lever",
  "clach lever": "lever",
  "kicker": "kick lever",
  "gear danda": "gear lever",
  "blinker": "indicator",
  "winker": "indicator",
  "side light": "indicator",
  "dhakkan": "petrol tank cap",
  "tank cap": "petrol tank cap",
  "race wire": "accelerator cable",
  "speedo wire": "meter cable",
  "mutthi": "handle grip",
  "paaydaan": "footrest rubber",
};

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 1,
  retryDelayMs = 1500
): Promise<Response> {
  let attempt = 0;
  while (true) {
    attempt++;
    const res = await fetch(url, options);
    if ((res.status === 429 || res.status === 503) && attempt <= maxRetries) {
      console.warn(`Gemini API returned status ${res.status}. Retrying in ${retryDelayMs}ms (attempt ${attempt}/${maxRetries})...`);
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      continue;
    }
    return res;
  }
}

async function callGeminiVision(
  apiKey: string,
  base64Image: string,
  mimeType: string,
  catalog: CatalogItem[],
  timeoutMs = 25000
): Promise<{ partName: string; matchedIds: string[]; keywords: string[]; confidence: number; rawText?: string }> {
  const model = "gemini-flash-latest";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  // Sliced catalog summary up to 300 products for complete store coverage
  const catalogList = catalog.slice(0, 300).map((item) => ({
    id: String(item.id),
    code: item.serial_code || item.code || "",
    name: item.name || "",
    category: item.category || "",
    spec: item.spec || "",
  }));

  const systemInstruction = `You are a master Indian two-wheeler motorcycle mechanic and computer-vision parts recognition AI (Hero Splendor, Super Splendor, Passion, HF Deluxe, Honda Shine, Unicorn, Bajaj Pulsar, Platina, etc.).

TASK:
Analyze the uploaded photo and identify the motorcycle spare part purely by its PHYSICAL SHAPE, GEOMETRY, SILHOUETTE, and MECHANICAL CONSTRUCTION.

REAL-WORLD WORKSHOP ROBUSTNESS:
1. Greasy / Oily Hands: The part is frequently held in human hands with dirty, greasy, or oil-stained fingers. IGNORE the human hand, skin, fingers, grease, and focus solely on the object being held.
2. Messy Backgrounds: IGNORE workshop floors, oily rags, cardboard boxes, tool trays, wrenches, engine crankcases, or messy workbench backgrounds. Isolate the foreground spare part.
3. Unboxed & Used Condition: The part may be completely loose/unboxed without stickers, labels, or retail packaging. It may be dirty, worn, rusted, scratched, or broken. Rely strictly on its mechanical geometry.

PHYSICAL SHAPE & GEOMETRY RECOGNITION GUIDE:
- Spark Plug Cap: L-shaped, 90-degree or 120-degree angled silicone/rubber boot with internal brass clip connector, spark plug terminal socket, and high-tension wire opening. Usually red, black, or blue silicone.
- Coupling Rubber: Wedge-shaped, fan-shaped, pie-shaped, or circular segment heavy black rubber damper blocks (often in a set of 4). They fit inside the rear wheel hub cushion drive.
- Brake Shoe: Crescent-curved semi-circular aluminum shoes with friction lining material bonded or riveted on outer circumference, pivot notch at one end, cam flat at other, and hole for return spring.
- Disc Brake Pad: Flat metal backing plate with rectangular/oval friction composite pad and caliper mounting ears/pin holes.
- Chain Kit / Sprocket: Large flat multi-toothed circular rear sprocket plate, small countershaft front sprocket, and/or roller drive chain links.
- Clutch Plate: Thin flat circular rings with friction cork/composite segments arranged around the outer circumference and interior splines/tabs.
- Clutch Assembly / Center & Hub: Cast aluminium basket or star-shaped inner center hub with splines for holding clutch plates.
- Cone Set / Ball Racer: Set of precision hardened steel cups, cones, and circular ball bearings for the motorcycle steering stem / T-rod neck.
- Wheel Bearing: Concentric steel rings with inner race, outer race, and sealed balls (e.g. marked 6301 2RS, 6202 2RS with black/blue rubber seals).
- Fork Oil Seal: Circular rubber oil seal ring with internal garter spring and wiper lip, sized ~30x42x10.5 mm for front fork shockers.
- Side Mirror: Oval, rectangular, or teardrop mirror head on threaded steel stalk rod.
- Brake & Clutch Lever Set: Cast alloy or forged hand levers with pivot bolt hole, reach curve, and rounded safety ball tip.
- Kick Lever: Curved steel or chrome kick-starter arm with bottom splined pinch clamp and rubber-sleeved or knurled folding top pedal.
- Gear Lever: Foot pedal lever with splined shaft clamp and front/rear toe rubber pads.
- Indicator / Bulb: Pointed or oval amber/clear plastic signal lamp with flexible rubber stem OR 12V 10W bayonet glass bulb.
- Headlight Bulb: 3-prong (HS1 / H4 / P43t) or round collar 12V 35/35W glass halogen bulb with dual tungsten filaments inside.
- Petrol Tank Cap: Chrome or black circular fuel filler cap with keyed cylinder lock and rubber sealing gasket.
- Air Filter: Oval, rectangular, or cylindrical pleated paper filter with rubber sealing rim, or polyurethane foam sponge.
- Oil Filter Paper: Small pleated paper cylindrical cartridge with metal/rubber end caps and center hole.
- Horn: Round metallic disc/saucer with diaphragm, rear mounting bracket, and 2 electrical spade terminals.
- Control Cables: Long flexible black conduit sheath with steel inner wire, barrel nipples, adjuster screws, and rubber boots (Brake, Clutch, Accelerator, Meter, Choke).
- Handle Grip: Tubular black rubber sleeve with anti-slip diamond/ribbed texture for handlebar.
- Footrest Rubber: Thick cylindrical ribbed rubber sleeve fitting over front/rear footpeg metal stay.
- Spark Plug: Hexagonal metal body with threaded base (short/long reach), white ceramic insulator, and top terminal.

INDIAN WORKSHOP VOCABULARY TO CATALOG TERMS:
- "Gulla rubber", "hub cushion", "damper rubber", "rear wheel rubber" -> Coupling rubber
- "Plug cap", "plug boot", "plug holder", "silicone cap", "HT cap" -> Spark plug cap
- "Chain garari", "sprocket set", "drive chain set" -> Chain kit set
- "Clutch leather", "friction plate", "pressure plate", "clutch chakka" -> Clutch plate / Clutch center & hub
- "Brake liner", "brake leather", "drum shoe" -> Brake shoe
- "Disc pad", "caliper pad" -> Disc brake pad front
- "Con set", "cone set", "steering racer", "t-stem cup & cone" -> Cone set / ball racer
- "Chakka bearing", "ball bearing" -> Wheel bearing (6301 / 6202)
- "Shocker seal", "chimta seal", "telescopic seal" -> Fork oil seal
- "Sheesha", "looking mirror" -> Side mirror
- "Muttha", "break handle", "clach patti" -> Brake & clutch lever set
- "Kicker danda" -> Kick lever
- "Gear danda", "gear patti" -> Gear lever
- "Blinker", "winker", "side light" -> Indicator / Indicator bulb
- "Petrol dhakkan", "tank lock" -> Petrol tank cap
- "Race wire" -> Accelerator cable
- "Meter wire", "speedo wire" -> Meter cable
- "Mutthi rubber" -> Handle grip
- "Paaydaan rubber" -> Footrest rubber

STORE CATALOG TO MATCH AGAINST (Up to 300 Items):
${JSON.stringify(catalogList)}

RESPONSE FORMAT (STRICT JSON ONLY):
Output valid JSON with the exact keys:
{
  "partName": "Standard Part Name (e.g. Spark plug cap red silicone, Coupling rubber, Brake shoe)",
  "matchedIds": ["ID1", "ID2"],
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "confidence": 0.95
}
If no exact catalog item matches, set "matchedIds": [] but still identify the physical partName and relevant keywords.`;

  const requestBody = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: "Examine the motorcycle spare part in this photo. Ignore oily hands, mechanic fingers, tools, and workshop background. Identify the component by its physical shape and mechanical geometry, map it to Indian motorcycle terminology, and match it to the catalog items. Return strictly JSON."
          },
          {
            inlineData: {
              mimeType: mimeType || "image/jpeg",
              data: base64Image,
            },
          },
        ],
      },
    ],
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.15,
      maxOutputTokens: 1024,
    },
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchWithRetry(
      endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      },
      1,
      1500
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini API (${res.status}): ${errText.slice(0, 200)}`);
    }

    const resJson = await res.json();
    const candidateText = resJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const cleanedText = candidateText.replace(/^```json\s*/, "").replace(/\s*```$/, "").trim();

    let parsed: any = {};
    try {
      parsed = JSON.parse(cleanedText);
    } catch {
      parsed = {};
    }

    const partName = typeof parsed.partName === "string" ? parsed.partName.trim() : (parsed.name || "");
    const rawIds = Array.isArray(parsed.matchedIds) ? parsed.matchedIds : (parsed.ids || []);
    const matchedIds = rawIds.map((id: any) => String(id)).filter((id: string) => id.length > 0);
    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords.map((k: any) => String(k).trim()).filter(Boolean)
      : (typeof parsed.keywords === "string" ? parsed.keywords.split(/\s+/) : []);

    const confidence = typeof parsed.confidence === "number" ? parsed.confidence : 0.85;

    return { partName, matchedIds, keywords, confidence, rawText: cleanedText };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      {
        success: false,
        error: "Method not allowed. Use POST.",
        partName: "",
        matchedIds: [],
        matches: [],
        keywords: []
      },
      405,
      corsHeaders
    );
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse(
      {
        success: false,
        error: "Invalid JSON body",
        partName: "",
        matchedIds: [],
        matches: [],
        keywords: []
      },
      400,
      corsHeaders
    );
  }

  // Support all common field variants sent by client
  const rawImage = body.imageBase64 || body.image || body.image_base64 || body.file || "";
  const clientMime = body.mimeType || body.mime_type || "image/jpeg";
  const { base64, mimeType } = extractBase64AndMime(rawImage, clientMime);

  if (!base64) {
    return jsonResponse(
      {
        success: false,
        error: "No image provided. Provide 'imageBase64' or 'image' data URL.",
        partName: "",
        matchedIds: [],
        matches: [],
        keywords: []
      },
      200,
      corsHeaders
    );
  }

  const rawCatalog = Array.isArray(body.catalog)
    ? body.catalog
    : (Array.isArray(body.products)
      ? body.products
      : (Array.isArray(body.items) ? body.items : []));

  const catalog: CatalogItem[] = rawCatalog.map((item: any, idx: number) => ({
    id: item.id !== undefined ? String(item.id) : String(idx + 1),
    serial_code: item.serial_code || item.code || "",
    category: item.category || "",
    name: item.name || "",
    spec: item.spec || "",
    rate: Number(item.rate ?? item.price) || 0,
    image_url: item.image_url || item.image || "",
  }));

  const apiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY") || Deno.env.get("GOOGLE_GENAI_API_KEY") || "";
  if (!apiKey) {
    return jsonResponse(
      {
        success: false,
        error: "GEMINI_API_KEY secret is not set in Supabase Edge Function environment.",
        partName: "",
        matchedIds: [],
        matches: [],
        keywords: []
      },
      200,
      corsHeaders
    );
  }

  let result: { partName: string; matchedIds: string[]; keywords: string[]; confidence: number } | null = null;
  try {
    result = await callGeminiVision(apiKey, base64, mimeType, catalog, 25000);
  } catch (err: any) {
    console.warn("Gemini vision recognition failed:", err?.message || err);
    return jsonResponse(
      {
        success: false,
        error: err?.message || "Visual recognition failed",
        partName: "",
        matchedIds: [],
        matches: [],
        keywords: []
      },
      200,
      corsHeaders
    );
  }

  // Validate matched IDs against current catalog
  const catalogIdsSet = new Set(catalog.map((c) => String(c.id)));
  const validMatchedIds = result.matchedIds.filter((id) => catalogIdsSet.has(String(id)));

  // If Gemini provided keywords or partName but no direct ID, run synonym-aware catalog scoring fallback
  if (validMatchedIds.length === 0 && (result.partName || result.keywords.length > 0)) {
    const rawTerms = [result.partName, ...result.keywords].join(" ").toLowerCase();

    // Expand raw terms using Indian mechanic synonyms
    const expandedTerms = new Set<string>();
    rawTerms.split(/[^a-z0-9]+/).filter((w) => w.length > 1).forEach((word) => expandedTerms.add(word));

    for (const [slang, standard] of Object.entries(INDIAN_PART_SYNONYM_MAP)) {
      if (rawTerms.includes(slang)) {
        standard.split(/\s+/).forEach((w) => expandedTerms.add(w));
      }
    }

    const searchTerms = Array.from(expandedTerms);

    const scored = catalog
      .map((item) => {
        const itemText = `${item.name} ${item.category} ${item.spec}`.toLowerCase();
        let score = 0;
        for (const term of searchTerms) {
          if (itemText.includes(term)) {
            score += term.length > 4 ? 3 : 1;
          }
        }
        return { id: String(item.id), score };
      })
      .filter((x) => x.score >= 3)
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      validMatchedIds.push(scored[0].id);
      if (scored.length > 1 && scored[1].score >= scored[0].score - 1) {
        validMatchedIds.push(scored[1].id);
      }
    }
  }

  const matches = validMatchedIds.map((id) => {
    const item = catalog.find((c) => String(c.id) === String(id));
    return {
      id: String(id),
      serial_code: item?.serial_code || "",
      name: item?.name || "",
      category: item?.category || "",
      confidence: result?.confidence ?? 0.85,
    };
  });

  return jsonResponse(
    {
      success: true,
      partName: result.partName,
      matchedIds: validMatchedIds,
      matches,
      keywords: result.keywords,
      error: undefined,
    },
    200,
    corsHeaders
  );
});
