// GHUMO BIKE STORE — DATA MODULE

const DEFAULT_ITEMS = [
      { id: 1, code: "#01", category: "Chain Kit", name: "Chain kit set super spl", spec: "hero orginal", price: 580, visible: true, image: "" },
      { id: 2, code: "#02", category: "Chain Kit", name: "Chain kit set super spl", spec: "D hero genuine", price: 420, visible: true, image: "" },
      { id: 3, code: "#03", category: "Chain Kit", name: "Chain kit set splendor plus", spec: "hero orginal", price: 540, visible: true, image: "" },
      { id: 4, code: "#04", category: "Clutch Plate", name: "Clutch plate splendor / passion", spec: "4 plate set", price: 145, visible: true, image: "" },
      { id: 5, code: "#05", category: "Clutch Plate", name: "Clutch assembly complete spl", spec: "heavy duty OE", price: 490, visible: true, image: "" },
      { id: 6, code: "#06", category: "Clutch Plate", name: "Clutch center & hub set spl", spec: "precision alloy", price: 260, visible: true, image: "" },
      { id: 7, code: "#07", category: "Brake Shoe", name: "Brake shoe splendor / deluxe", spec: "with spring", price: 85, visible: true, image: "" },
      { id: 8, code: "#08", category: "Brake Shoe", name: "Disc brake pad front shine / unicorn", spec: "ceramic", price: 95, visible: true, image: "" },
      { id: 9, code: "#09", category: "Cables", name: "Brake cable Bs6 spl", spec: "1 year Granty", price: 65, visible: true, image: "" },
      { id: 10, code: "#10", category: "Cables", name: "Brake cable super", spec: "1 year Granty", price: 48, visible: true, image: "" },
      { id: 11, code: "#11", category: "Cables", name: "Clutch cable splendor plus", spec: "1 year Granty", price: 45, visible: true, image: "" },
      { id: 12, code: "#12", category: "Cables", name: "Clutch cable super splendor", spec: "1 year Granty", price: 52, visible: true, image: "" },
      { id: 13, code: "#13", category: "Cables", name: "Accelerator cable spl / passion", spec: "1 year Granty", price: 38, visible: true, image: "" },
      { id: 14, code: "#14", category: "Cables", name: "Meter cable splendor / deluxe", spec: "1 year Granty", price: 42, visible: true, image: "" },
      { id: 15, code: "#15", category: "Cables", name: "Choke cable splendor BS4/BS6", spec: "1 year Granty", price: 35, visible: true, image: "" },
      { id: 16, code: "#16", category: "Cables", name: "Seat lock cable splendor", spec: "heavy wire", price: 32, visible: true, image: "" },
      { id: 17, code: "#17", category: "Filters", name: "Air filter splendor plus / pro", spec: "high dust holding", price: 55, visible: true, image: "" },
      { id: 18, code: "#18", category: "Filters", name: "Air filter super splendor / glamour", spec: "OE fitment", price: 68, visible: true, image: "" },
      { id: 19, code: "#19", category: "Filters", name: "Oil filter paper pulsar / apache", spec: "micro filter", price: 38, visible: true, image: "" },
      { id: 20, code: "#20", category: "Rubber & Grips", name: "Coupling rubber super splendor (Set of 4)", spec: "heavy EPDM", price: 35, visible: true, image: "" },
      { id: 21, code: "#21", category: "Rubber & Grips", name: "Coupling rubber splendor plus (Set of 4)", spec: "shock absorbent", price: 28, visible: true, image: "" },
      { id: 22, code: "#22", category: "Rubber & Grips", name: "Handle grip black universal pair", spec: "anti-slip", price: 25, visible: true, image: "" },
      { id: 23, code: "#23", category: "Rubber & Grips", name: "Footrest rubber front pair spl", spec: "heavy core", price: 30, visible: true, image: "" },
      { id: 24, code: "#24", category: "Electrical", name: "Spark plug cap red silicone", spec: "brass connector", price: 22, visible: true, image: "" },
      { id: 25, code: "#25", category: "Electrical", name: "Spark plug 4-stroke short thread", spec: "splendor / platina", price: 65, visible: true, image: "" },
      { id: 26, code: "#26", category: "Electrical", name: "Headlight bulb 12V 35/35W halogen", spec: "high brightness", price: 45, visible: true, image: "" },
      { id: 27, code: "#27", category: "Electrical", name: "Indicator bulb 12V 10W (Box of 10)", spec: "amber", price: 60, visible: true, image: "" },
      { id: 28, code: "#28", category: "Electrical", name: "Horn 12V loud waterproof", spec: "sharp tone", price: 95, visible: true, image: "" },
      { id: 29, code: "#29", category: "Bearings & Seals", name: "Wheel bearing 6301 2RS", spec: "double seal", price: 45, visible: true, image: "" },
      { id: 30, code: "#30", category: "Bearings & Seals", name: "Wheel bearing 6202 2RS", spec: "high speed", price: 48, visible: true, image: "" },
      { id: 31, code: "#31", category: "Bearings & Seals", name: "Fork oil seal pair 30x42x10.5", spec: "leak-proof", price: 42, visible: true, image: "" },
      { id: 32, code: "#32", category: "Bearings & Seals", name: "Cone set / ball racer spl", spec: "hardened steel", price: 85, visible: true, image: "" },
      { id: 33, code: "#33", category: "Body Parts", name: "Side mirror pair splendor / shine", spec: "wide glass", price: 110, visible: true, image: "" },
      { id: 34, code: "#34", category: "Body Parts", name: "Brake & clutch lever set spl", spec: "alloy finish", price: 65, visible: true, image: "" },
      { id: 35, code: "#35", category: "Body Parts", name: "Kick lever complete splendor", spec: "chrome heavy", price: 140, visible: true, image: "" },
      { id: 36, code: "#36", category: "Body Parts", name: "Gear lever splendor plus", spec: "with rubber", price: 75, visible: true, image: "" },
      { id: 37, code: "#37", category: "Body Parts", name: "Indicator set of 4 spl", spec: "flexible stem", price: 160, visible: true, image: "" },
      { id: 38, code: "#38", category: "Body Parts", name: "Petrol tank cap with 2 keys spl", spec: "rust-free", price: 115, visible: true, image: "" }
    ];

const HI_PART_MAP = {
      "चेन": "chain", "चैन": "chain", "किट": "kit", "क्लच": "clutch", "प्लेट": "plate",
      "ब्रेक": "brake", "शू": "shoe", "पैड": "pad", "केबल": "cable", "तार": "cable",
      "फिल्टर": "filter", "एयर": "air", "ऑयल": "oil", "रबर": "rubber", "ग्रिप": "grip",
      "बल्ब": "bulb", "हेडलाइट": "headlight", "हॉर्न": "horn", "स्पार्क": "spark", "प्लग": "plug",
      "बेयरिंग": "bearing", "बैरिंग": "bearing", "सील": "seal", "मिरर": "mirror", "शीशा": "mirror",
      "इंडिकेटर": "indicator", "किक": "kick", "गियर": "gear", "लीवर": "lever", "टंकी": "tank",
      "स्प्लेंडर": "splendor", "सुपर": "super", "पैशन": "passion", "शाइन": "shine", "पल्सर": "pulsar",
      "गुल्ला": "coupling rubber", "डैम्पर": "coupling rubber", "गरारी": "chain kit",
      "लाइनर": "brake shoe", "लेदर": "brake shoe", "बूट": "spark plug cap",
      "कॉन": "cone set", "रैसर": "ball racer"
    };

const TYPO_ALIASES = {
      spl: "splendor", splndr: "splendor", splender: "splendor", splendr: "splendor", spdr: "splendor",
      cluch: "clutch", cltch: "clutch", kluch: "clutch", clut: "clutch",
      chan: "chain", chane: "chain", chn: "chain", cain: "chain",
      brek: "brake", brak: "brake", brke: "brake", break: "brake",
      pasion: "passion", pashan: "passion", passon: "passion", psn: "passion",
      orginal: "original", orignal: "original", orgnl: "original", orig: "original",
      genuin: "genuine", genune: "genuine",
      cabl: "cable", kabl: "cable", kabal: "cable", cble: "cable",
      fltr: "filter", filtr: "filter", filtar: "filter",
      bering: "bearing", bairing: "bearing", bring: "bearing",
      miror: "mirror", mrror: "mirror", mirr: "mirror",
      ruber: "rubber", rabar: "rubber", rbbr: "rubber",
      indcator: "indicator", indicater: "indicator", indctr: "indicator",
      shne: "shine", shain: "shine", dlx: "deluxe", delux: "deluxe",
      glamor: "glamour", glamr: "glamour", pulser: "pulsar", plsr: "pulsar",
      platna: "platina", sprk: "spark", hedlight: "headlight", headlite: "headlight",
      levr: "lever", levar: "lever", petrl: "petrol", kic: "kick", kik: "kick",
      ger: "gear", geer: "gear", sel: "seal", shoo: "shoe", shu: "shoe",
      granty: "warranty", waranty: "warranty", supr: "super", sup: "super",
      blb: "bulb", hrn: "horn", plg: "plug", grip: "grip", grp: "grip",
      gulla: "coupling rubber", damper: "coupling rubber", cushion: "coupling rubber",
      garari: "chain kit", sprocket: "chain kit", liner: "brake shoe",
      leather: "brake shoe", conset: "cone set"
    };

const KNOWN_BIKES = [
      { label: "Splendor", keys: ["splendor", "spl"] },
      { label: "Super Splendor", keys: ["super spl", "super splendor"] },
      { label: "Splendor Plus", keys: ["splendor plus"] },
      { label: "Passion", keys: ["passion"] },
      { label: "Shine", keys: ["shine"] },
      { label: "Unicorn", keys: ["unicorn"] },
      { label: "Deluxe", keys: ["deluxe"] },
      { label: "Glamour", keys: ["glamour"] },
      { label: "Pulsar", keys: ["pulsar"] },
      { label: "Apache", keys: ["apache"] },
      { label: "Platina", keys: ["platina"] }
    ];

function deriveProductSpecs(item) {
  if (!item) return { bikes: "", material: "", colour: "", warranty: "", categorySpec: "" };
  const s = (item.specs && typeof item.specs === "object") ? item.specs : {};
  return {
    bikes: String(s.bikes !== undefined && s.bikes !== null ? s.bikes : (s.compatible_bikes || "")).trim(),
    material: String(s.material !== undefined && s.material !== null ? s.material : (s.quality_grade || "")).trim(),
    colour: String(s.colour !== undefined && s.colour !== null ? s.colour : (s.colour_finish || "")).trim(),
    warranty: String(s.warranty !== undefined && s.warranty !== null ? s.warranty : "").trim(),
    categorySpec: String(s.categorySpec !== undefined && s.categorySpec !== null ? s.categorySpec : "").trim()
  };
}

function hasAnyProductSpecs(item) {
  if (!item) return false;
  const s = deriveProductSpecs(item);
  return Boolean(s.bikes || s.material || s.colour || s.warranty || s.categorySpec);
}

function isPreviewEnvironment() {
  try {
    if (typeof window === "undefined" || !window.location) return false;
    const h = String(window.location.hostname || "").toLowerCase();
    if (h.includes("ghumobike.com") || h.includes("github.io")) {
      return false;
    }
    return (
      h.includes("aistudio") ||
      h.includes("googleusercontent") ||
      h.includes("run.app") ||
      h.startsWith("ais-") ||
      h === "localhost" ||
      h === "127.0.0.1"
    );
  } catch (err) {
    return false;
  }
}

if (typeof window !== "undefined") {
  window.DEFAULT_ITEMS = DEFAULT_ITEMS;
  window.HI_PART_MAP = HI_PART_MAP;
  window.TYPO_ALIASES = TYPO_ALIASES;
  window.KNOWN_BIKES = KNOWN_BIKES;
  window.deriveProductSpecs = deriveProductSpecs;
  window.hasAnyProductSpecs = hasAnyProductSpecs;
  window.isPreviewEnvironment = isPreviewEnvironment;
}

