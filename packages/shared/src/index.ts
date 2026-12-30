import { z } from "zod";

/** Site-wide constants. */
/**
 * Legal/operator details shown on the Terms, Privacy, Refund and Contact pages.
 * EDIT THESE before applying for Razorpay KYC / going live — they must match the
 * name and address on your KYC documents.
 */
export const LEGAL = {
  operatorName: "[Your full legal name or registered business name]",
  operatorType: "an individual / sole proprietor", // e.g. "a sole proprietorship", "a registered company"
  address: "[Street address, City, State, PIN code, India]",
  phone: "[Optional contact phone number]",
  grievanceOfficer: "[Your name]", // required by Indian IT Rules / DPDP Act
  jurisdictionCity: "[Your city]", // courts with jurisdiction
  lastUpdated: "30 December 2026",
} as const;

export const SITE = {
  name: "PrintArtZ",
  domain: "printartz.co.in",
  tagline: "Accurate, printable school-project images for parents — made in minutes.",
  supportEmail: "support@printartz.co.in",
} as const;

/**
 * Paper presets. All dimensions are stored in MILLIMETRES.
 * Convert to pixels only at export boundaries (per print-accuracy strategy).
 */
export const PAPER_SIZES = {
  a4: { id: "a4", label: "A4", widthMm: 210, heightMm: 297 },
  chart: { id: "chart", label: "Chart paper", widthMm: 559, heightMm: 711 },
  halfChart: { id: "halfChart", label: "Half chart paper", widthMm: 356, heightMm: 559 },
} as const;

export type PaperSizeId = keyof typeof PAPER_SIZES;

/** Initial MVP project categories. */
export const PROJECT_CATEGORIES = [
  { id: "cutout", label: "Cutout sheet", description: "Printable cutouts — animals, fruits, shapes, objects." },
  { id: "coloring", label: "Coloring sheet", description: "Simple black-and-white images for coloring." },
  { id: "chart", label: "Project chart layout", description: "Multiple elements placed on a single chart page." },
  { id: "labels", label: "Labels & headings", description: "Decorative labels, headings and titles." },
] as const;

export type ProjectCategoryId = (typeof PROJECT_CATEGORIES)[number]["id"];

/** Supported visual styles. */
export const STYLES = [
  { id: "realistic", label: "Realistic" },
  { id: "cartoon", label: "Cartoon" },
  { id: "coloring-book", label: "Coloring book" },
  { id: "sketch", label: "Sketch" },
] as const;

export type StyleId = (typeof STYLES)[number]["id"];

/** Free generations before paid usage kicks in. */
export const FREE_GENERATION_QUOTA = 5;

/** Credit packs (1 credit = 1 generation). Amounts in paise (INR x 100). */
export const CREDIT_PACKS = [
  { id: "pack10", credits: 10, amountPaise: 4900, label: "10 generations" },
  { id: "pack30", credits: 30, amountPaise: 12900, label: "30 generations" },
] as const;
export type CreditPackId = (typeof CREDIT_PACKS)[number]["id"];

/** One-off price to unlock the print-ready PDF/PNG download of one generation. */
export const DOWNLOAD_UNLOCK_PAISE = 900;

export const formatInr = (paise: number) => `₹${(paise / 100).toFixed(paise % 100 ? 2 : 0)}`;

/** Zod schema for a project-generation request (early draft). */
export const projectRequestSchema = z.object({
  instruction: z.string().min(3).max(4000),
  category: z.enum(["cutout", "coloring", "chart", "labels"]),
  paperSize: z.enum(["a4", "chart", "halfChart"]),
  style: z.enum(["realistic", "cartoon", "coloring-book", "sketch"]).optional(),
  paperColor: z.string().optional(),
});

export type ProjectRequestInput = z.infer<typeof projectRequestSchema>;
