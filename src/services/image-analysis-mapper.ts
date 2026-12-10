/**
 * @module services/image-analysis-mapper
 * Normalizes AI Image Analysis Specialist JSON arrays, enforces strict placeholder
 * invariants for unverified attributes, and projects detected objects into the
 * Firestore-compatible Lost & Found report schema without fabricating facts.
 */
import { FIELD_LIMITS } from "@/config/limits";
import type {
  ApparelObjectAttributes,
  DetectedImageObject,
  ExtractionMode,
  ExtractedAttributes,
  ImageValidationErrorItem,
  ItemCategory,
  LogoObjectAttributes,
  OtherObjectAttributes,
  PhoneObjectAttributes,
} from "@/types";
import { normalizeCategory, sanitizeText } from "@/utils/validation";

const PLACEHOLDER_RE = /^\[[A-Z0-9_]+\]$/;

export interface MappedImageAnalysis {
  suggestedCategory: ItemCategory;
  suggestedTitle: string;
  suggestedDescription: string;
  attributes: ExtractedAttributes;
  detectedObjects: DetectedImageObject[];
  validationError?: ImageValidationErrorItem["error"];
  fallbackReason?: string;
  diagnosticCode?: string;
}

export function isPlaceholderValue(value: unknown): boolean {
  if (typeof value !== "string") return true;
  const trimmed = value.trim();
  return !trimmed || PLACEHOLDER_RE.test(trimmed) || trimmed.toLowerCase() === "unknown";
}

function cleanFieldOrPlaceholder(value: unknown, placeholder: string): string {
  const cleaned = sanitizeText(value, FIELD_LIMITS.detectedFieldLength);
  if (!cleaned || cleaned.toLowerCase() === "unknown") return placeholder;
  return cleaned;
}

function cleanColorArray(value: unknown): string[] {
  if (!Array.isArray(value)) return ["[COLOR]"];
  const valid = value
    .map((c) => sanitizeText(c, FIELD_LIMITS.colorItem))
    .filter(Boolean)
    .slice(0, FIELD_LIMITS.geminiMaxColors);
  return valid.length > 0 ? valid : ["[COLOR]"];
}

function normalizePhone(raw: Record<string, unknown>, attrs: Record<string, unknown>): DetectedImageObject {
  const brand = cleanFieldOrPlaceholder(attrs.brand, "[BRAND]");
  const model = cleanFieldOrPlaceholder(attrs.model, "[MODEL]");
  const fallbackName = [brand, model].filter((v) => !isPlaceholderValue(v)).join(" ") || "[NAME_OR_PLACEHOLDER]";
  const identifiedName = isPlaceholderValue(raw.identified_name)
    ? fallbackName
    : sanitizeText(raw.identified_name, FIELD_LIMITS.detectedFieldLength);

  const normalizedAttrs: PhoneObjectAttributes = {
    brand,
    model,
    screen_size: cleanFieldOrPlaceholder(attrs.screen_size, "[SCREEN_SIZE]"),
    processor: cleanFieldOrPlaceholder(attrs.processor, "[PROCESSOR]"),
    storage: cleanFieldOrPlaceholder(attrs.storage, "[STORAGE]"),
    rear_camera: cleanFieldOrPlaceholder(attrs.rear_camera, "[CAMERA_SPECS]"),
    front_camera: cleanFieldOrPlaceholder(attrs.front_camera, "[CAMERA_SPECS]"),
    release_year: cleanFieldOrPlaceholder(attrs.release_year, "[RELEASE_YEAR]"),
    operating_system: cleanFieldOrPlaceholder(attrs.operating_system, "[OPERATING_SYSTEM]"),
  };

  return {
    object_type: "Phone",
    identified_name: identifiedName,
    attributes: normalizedAttrs,
  };
}

function normalizeApparel(raw: Record<string, unknown>, attrs: Record<string, unknown>): DetectedImageObject {
  const type = cleanFieldOrPlaceholder(attrs.type, "[UNKNOWN]");
  const primaryColors = cleanColorArray(attrs.primary_colors);
  const firstColor = primaryColors.find((c) => !isPlaceholderValue(c)) || "";
  const fallbackName =
    [firstColor, !isPlaceholderValue(type) ? type : ""].filter(Boolean).join(" ") ||
    "[NAME_OR_PLACEHOLDER]";

  const normalizedAttrs: ApparelObjectAttributes = {
    type,
    material: cleanFieldOrPlaceholder(attrs.material, "[MATERIAL]"),
    primary_colors: primaryColors,
    brand: cleanFieldOrPlaceholder(attrs.brand, "[BRAND]"),
    visible_logo: cleanFieldOrPlaceholder(attrs.visible_logo, "[LOGO_DESCRIPTION]"),
    pattern: cleanFieldOrPlaceholder(attrs.pattern, "[PATTERN]"),
    style_details: cleanFieldOrPlaceholder(attrs.style_details, "[STYLE_DETAILS]"),
  };

  return {
    object_type: "Apparel",
    identified_name: isPlaceholderValue(raw.identified_name)
      ? fallbackName
      : sanitizeText(raw.identified_name, FIELD_LIMITS.detectedFieldLength),
    attributes: normalizedAttrs,
  };
}

function normalizeLogo(raw: Record<string, unknown>, attrs: Record<string, unknown>): DetectedImageObject {
  const brandName = cleanFieldOrPlaceholder(attrs.brand_name, "[BRAND_NAME]");
  const identifiedName = isPlaceholderValue(raw.identified_name)
    ? brandName === "[BRAND_NAME]"
      ? "[BRAND_OR_PLACEHOLDER]"
      : brandName
    : sanitizeText(raw.identified_name, FIELD_LIMITS.detectedFieldLength);

  const normalizedAttrs: LogoObjectAttributes = {
    brand_name: brandName,
    logo_type: cleanFieldOrPlaceholder(attrs.logo_type, "[LOGO_TYPE]"),
    visual_description: cleanFieldOrPlaceholder(attrs.visual_description, "[DESCRIPTION]"),
    dominant_colors: cleanColorArray(attrs.dominant_colors),
    text: cleanFieldOrPlaceholder(attrs.text, "[VISIBLE_TEXT]"),
    tagline: cleanFieldOrPlaceholder(attrs.tagline, "[TAGLINE]"),
  };

  return {
    object_type: "Logo",
    identified_name: identifiedName,
    attributes: normalizedAttrs,
  };
}

function normalizeOther(raw: Record<string, unknown>, attrs: Record<string, unknown>): DetectedImageObject {
  const normalizedAttrs: OtherObjectAttributes = {
    category: cleanFieldOrPlaceholder(attrs.category, "[CATEGORY]"),
    description: cleanFieldOrPlaceholder(attrs.description, "[DESCRIPTION]"),
    primary_colors: cleanColorArray(attrs.primary_colors),
    material: cleanFieldOrPlaceholder(attrs.material, "[MATERIAL]"),
    visible_text: cleanFieldOrPlaceholder(attrs.visible_text, "[TEXT]"),
  };

  return {
    object_type: "Other",
    identified_name: cleanFieldOrPlaceholder(raw.identified_name, "[OBJECT_NAME]"),
    attributes: normalizedAttrs,
  };
}

const CATEGORY_KEYWORD_MAP: Array<{ pattern: RegExp; category: ItemCategory }> = [
  {
    pattern:
      /\b(phones?|smartphones?|laptops?|tablets?|earbuds?|earphones?|airpods?|headphones?|headsets?|audio|speakers?|cameras?|chargers?|smartwatch(?:es)?|watches|electronics?)\b/i,
    category: "Electronics",
  },
  {
    pattern: /\b(wallets?|purses?|bags?|backpacks?|rucksacks?|totes?|satchels?|luggage|pouch(?:es)?)\b/i,
    category: "Wallets & Bags",
  },
  { pattern: /\b(keys?|keychains?|fobs?|lanyards?)\b/i, category: "Keys" },
  {
    pattern: /\b(passports?|id cards?|badges?|licenses?|cards?|documents?|notebooks?|books?)\b/i,
    category: "Documents & IDs",
  },
  {
    pattern: /\b(rings?|necklaces?|bracelets?|earrings?|sunglasses|glasses|jewelry|watch)\b/i,
    category: "Jewelry & Accessories",
  },
  {
    pattern:
      /\b(shirts?|t-shirts?|hoodies?|jackets?|coats?|trousers|pants|dresses?|sweaters?|caps?|hats?|shoes?|sneakers?|apparel|clothing)\b/i,
    category: "Clothing",
  },
];

function inferCategoryFromObjects(objects: DetectedImageObject[]): ItemCategory {
  const nonLogo = objects.find((obj) => obj.object_type !== "Logo") || objects[0];
  if (!nonLogo) return "Other";
  if (nonLogo.object_type === "Phone") return "Electronics";
  if (nonLogo.object_type === "Apparel") return "Clothing";

  const candidateText =
    nonLogo.object_type === "Other"
      ? `${nonLogo.attributes.category} ${nonLogo.identified_name} ${nonLogo.attributes.description}`
      : `${nonLogo.identified_name}`;

  const direct = normalizeCategory(
    nonLogo.object_type === "Other" ? nonLogo.attributes.category : ""
  );
  if (direct !== "Other") return direct;

  for (const rule of CATEGORY_KEYWORD_MAP) {
    if (rule.pattern.test(candidateText)) {
      return rule.category;
    }
  }
  return "Other";
}

function adaptLegacyObjectResponse(raw: Record<string, unknown>): DetectedImageObject {
  const colors = cleanColorArray(raw.colors);
  const brand = cleanFieldOrPlaceholder(raw.brandOrModel, "[UNKNOWN]");
  const marks = Array.isArray(raw.distinguishingMarks)
    ? raw.distinguishingMarks.map((m) => sanitizeText(m, FIELD_LIMITS.markItem)).filter(Boolean)
    : [];
  const summary = cleanFieldOrPlaceholder(raw.summary, "[DESCRIPTION]");
  const category = cleanFieldOrPlaceholder(raw.suggestedCategory, "[CATEGORY]");
  const material = cleanFieldOrPlaceholder(raw.material, "[MATERIAL]");
  const name = !isPlaceholderValue(brand)
    ? brand
    : !isPlaceholderValue(category)
      ? category
      : "[OBJECT_NAME]";

  return {
    object_type: "Other",
    identified_name: name,
    attributes: {
      category,
      description: summary,
      primary_colors: colors,
      material,
      visible_text: marks.join("; ") || "[TEXT]",
    },
  };
}

export function normalizeDetectedObjects(raw: unknown): {
  objects: DetectedImageObject[];
  validationError?: ImageValidationErrorItem["error"];
} {
  const items = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
  if (items.length === 0) return { objects: [] };

  const firstErr = items.find(
    (entry): entry is ImageValidationErrorItem =>
      Boolean(
        entry &&
          typeof entry === "object" &&
          "error" in entry &&
          (entry as ImageValidationErrorItem).error?.code === "INVALID_IMAGE"
      )
  );
  if (firstErr) {
    return {
      objects: [],
      validationError: {
        code: "INVALID_IMAGE",
        message:
          sanitizeText(firstErr.error.message, FIELD_LIMITS.summary) ||
          "The supplied input is not a valid or readable image.",
      },
    };
  }

  const objects: DetectedImageObject[] = [];
  const seen = new Set<string>();

  for (const entry of items) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;

    if (!("object_type" in record) && ("suggestedCategory" in record || "brandOrModel" in record)) {
      const adapted = adaptLegacyObjectResponse(record);
      objects.push(adapted);
      continue;
    }

    const attrs =
      record.attributes && typeof record.attributes === "object"
        ? (record.attributes as Record<string, unknown>)
        : {};
    const typeRaw = String(record.object_type || "Other").trim();

    let normalized: DetectedImageObject;
    if (typeRaw === "Phone") normalized = normalizePhone(record, attrs);
    else if (typeRaw === "Apparel") normalized = normalizeApparel(record, attrs);
    else if (typeRaw === "Logo") normalized = normalizeLogo(record, attrs);
    else normalized = normalizeOther(record, attrs);

    const dedupeKey = `${normalized.object_type}::${normalized.identified_name.toLowerCase()}`;
    if (!isPlaceholderValue(normalized.identified_name) && seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    objects.push(normalized);
    if (objects.length >= FIELD_LIMITS.maxDetectedObjects) break;
  }

  return { objects };
}

export function deriveAnalysisFromDetectedObjects(
  objects: DetectedImageObject[],
  extractionMode: ExtractionMode
): MappedImageAnalysis {
  if (objects.length === 0) {
    return {
      suggestedCategory: "Other",
      suggestedTitle: "",
      suggestedDescription: "",
      detectedObjects: [],
      attributes: {
        colors: [],
        material: "",
        brandOrModel: "",
        distinguishingMarks: [],
        summary: "No distinct verifiable objects were identified in this photograph.",
        extractionMode,
      },
    };
  }

  const primary = objects.find((obj) => obj.object_type !== "Logo") || objects[0];
  const colorSet = new Set<string>();
  const markSet = new Set<string>();
  const brands: string[] = [];
  const materials: string[] = [];
  const summaryParts: string[] = [];

  for (const obj of objects) {
    if (obj.object_type === "Phone") {
      if (!isPlaceholderValue(obj.attributes.brand)) brands.push(obj.attributes.brand);
      if (!isPlaceholderValue(obj.attributes.model)) brands.push(obj.attributes.model);
      if (!isPlaceholderValue(obj.attributes.rear_camera)) {
        markSet.add(`Rear camera: ${obj.attributes.rear_camera}`);
      }
      if (!isPlaceholderValue(obj.attributes.operating_system)) {
        markSet.add(`OS: ${obj.attributes.operating_system}`);
      }
      const phoneLabel = !isPlaceholderValue(obj.identified_name)
        ? obj.identified_name
        : "Mobile phone";
      summaryParts.push(`Phone: ${phoneLabel}`);
    } else if (obj.object_type === "Apparel") {
      obj.attributes.primary_colors.forEach((c) => !isPlaceholderValue(c) && colorSet.add(c));
      if (!isPlaceholderValue(obj.attributes.brand)) brands.push(obj.attributes.brand);
      if (!isPlaceholderValue(obj.attributes.material)) materials.push(obj.attributes.material);
      if (!isPlaceholderValue(obj.attributes.visible_logo)) markSet.add(obj.attributes.visible_logo);
      if (!isPlaceholderValue(obj.attributes.pattern)) markSet.add(`Pattern: ${obj.attributes.pattern}`);
      if (!isPlaceholderValue(obj.attributes.style_details)) markSet.add(obj.attributes.style_details);
      const itemLabel = !isPlaceholderValue(obj.identified_name)
        ? obj.identified_name
        : !isPlaceholderValue(obj.attributes.type)
          ? obj.attributes.type
          : "Apparel item";
      summaryParts.push(`Apparel: ${itemLabel}`);
    } else if (obj.object_type === "Logo") {
      obj.attributes.dominant_colors.forEach((c) => !isPlaceholderValue(c) && colorSet.add(c));
      if (!isPlaceholderValue(obj.attributes.brand_name)) brands.push(obj.attributes.brand_name);
      if (!isPlaceholderValue(obj.attributes.visual_description)) {
        markSet.add(obj.attributes.visual_description);
      }
      if (!isPlaceholderValue(obj.attributes.text)) {
        markSet.add(`Visible text: "${obj.attributes.text}"`);
      }
      const logoLabel = !isPlaceholderValue(obj.identified_name) ? obj.identified_name : "Logo marking";
      summaryParts.push(`Logo: ${logoLabel}`);
    } else {
      obj.attributes.primary_colors.forEach((c) => !isPlaceholderValue(c) && colorSet.add(c));
      if (!isPlaceholderValue(obj.attributes.material)) materials.push(obj.attributes.material);
      if (!isPlaceholderValue(obj.attributes.visible_text)) {
        markSet.add(`Marking: ${obj.attributes.visible_text}`);
      }
      const desc = !isPlaceholderValue(obj.attributes.description)
        ? obj.attributes.description
        : obj.identified_name;
      if (!isPlaceholderValue(desc)) summaryParts.push(desc);
    }
  }

  const brandOrModel = Array.from(new Set(brands)).join(" · ").slice(0, FIELD_LIMITS.brandOrModel);
  const material = Array.from(new Set(materials)).join(", ").slice(0, FIELD_LIMITS.material);
  const colors = Array.from(colorSet).slice(0, FIELD_LIMITS.geminiMaxColors);
  const distinguishingMarks = Array.from(markSet).slice(0, FIELD_LIMITS.geminiMaxMarks);
  const summary =
    summaryParts.join("; ").slice(0, FIELD_LIMITS.summary) ||
    "Visual attributes extracted by Gemini.";

  const rawPrimaryTitle = !isPlaceholderValue(primary.identified_name)
    ? primary.identified_name
    : brandOrModel;
  const primaryBrand = brands[0]?.trim() || "";
  const suggestedTitle = (
    primaryBrand &&
    rawPrimaryTitle &&
    !rawPrimaryTitle.toLowerCase().includes(primaryBrand.toLowerCase())
      ? `${primaryBrand} ${rawPrimaryTitle}`
      : rawPrimaryTitle
  ).slice(0, FIELD_LIMITS.title);

  const descriptionLines: string[] = [];
  if (summary && !isPlaceholderValue(summary)) descriptionLines.push(summary);
  if (colors.length > 0) descriptionLines.push(`Colors: ${colors.join(", ")}.`);
  if (material) descriptionLines.push(`Material: ${material}.`);
  if (distinguishingMarks.length > 0) {
    descriptionLines.push(`Visible details: ${distinguishingMarks.join("; ")}.`);
  }

  return {
    suggestedCategory: inferCategoryFromObjects(objects),
    suggestedTitle,
    suggestedDescription: descriptionLines.join(" ").slice(0, FIELD_LIMITS.description),
    detectedObjects: objects,
    attributes: {
      colors,
      material,
      brandOrModel,
      distinguishingMarks,
      summary,
      extractionMode,
    },
  };
}
