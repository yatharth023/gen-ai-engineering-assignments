import { tool } from "langchain";
import { z } from "zod";
import {
  findProductByName,
  filterProducts,
  checkProductStock,
  calculateCombinedPrice,
} from "../services/catalogueService.js";

// Export Zod schemas independently so they can be unit-tested directly.
export const searchProductSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(1, "productName must be a non-empty string")
    .describe("Exact name of the product to look up in the store catalogue (e.g., 'MacBook Air', 'ASUS Vivobook')."),
});

export const filterProductsSchema = z.object({
  category: z
    .string()
    .trim()
    .min(1, "category must be a non-empty string")
    .describe("Product category to filter by (e.g., 'laptop', 'accessories')."),
  maxPrice: z
    .number()
    .finite("maxPrice must be a finite number")
    .min(0, "maxPrice cannot be negative")
    .optional()
    .describe("Optional maximum price in INR (inclusive). Must be a non-negative finite number."),
  minRamGB: z
    .number()
    .finite("minRamGB must be a finite number")
    .refine((val) => val > 0, "minRamGB must be greater than 0")
    .optional()
    .describe("Optional minimum RAM requirement in GB (e.g., 8 or 16). Products without RAM metadata will be excluded."),
});

export const checkStockSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(1, "productName must be a non-empty string")
    .describe("Exact name of the product to check stock and availability for (e.g., 'Dell Inspiron')."),
});

export const calculateCombinedPriceSchema = z.object({
  items: z
    .array(
      z.object({
        productName: z
          .string()
          .trim()
          .min(1, "productName must be a non-empty string")
          .describe("Exact product name from the store catalogue."),
        quantity: z
          .number()
          .int("quantity must be an integer")
          .min(1, "quantity must be a positive integer")
          .describe("Number of units to include (must be a positive integer)."),
      })
    )
    .min(1, "items must contain at least one product")
    .describe("List of products and quantities to sum using exact store prices."),
  budget: z
    .number()
    .finite("budget must be a finite number")
    .min(0, "budget cannot be negative")
    .optional()
    .describe("Optional budget in INR to compare against the combined total."),
});

/**
 * Custom Tool A: Exact internal catalogue lookup by product name.
 */
export const searchProductTool = tool(
  async ({ productName }) => {
    const result = findProductByName(productName);
    return JSON.stringify(result);
  },
  {
    name: "search_product",
    description:
      "Look up a single product in the internal store catalogue by exact name (case- and whitespace-insensitive). " +
      "Use this to get store price in INR, category, RAM (when available), and stock information.",
    schema: searchProductSchema,
  }
);

/**
 * Custom Tool B: Filter internal catalogue products by category, optional maxPrice, and optional minRamGB.
 */
export const filterProductsTool = tool(
  async ({ category, maxPrice, minRamGB }) => {
    const result = filterProducts({ category, maxPrice, minRamGB });
    return JSON.stringify(result);
  },
  {
    name: "filter_products",
    description:
      "Filter the internal store catalogue by category, with optional inclusive maxPrice (INR) and optional minRamGB. " +
      "Use this when browsing categories, applying budget caps, or checking RAM requirements. Returns all matching products with stock status.",
    schema: filterProductsSchema,
  }
);

/**
 * Custom Tool C: Check stock quantity and availability for a product.
 */
export const checkStockTool = tool(
  async ({ productName }) => {
    const result = checkProductStock(productName);
    return JSON.stringify(result);
  },
  {
    name: "check_stock",
    description:
      "Check the current store stock quantity and availability status (In stock vs Out of stock) for a specific product by name. " +
      "Use this whenever the user asks whether a product is available or how many units are in stock.",
    schema: checkStockSchema,
  }
);

/**
 * Optional Bonus Tool: Calculate combined price of multiple store products against an optional budget.
 */
export const calculateCombinedPriceTool = tool(
  async ({ items, budget }) => {
    const result = calculateCombinedPrice({ items, budget });
    return JSON.stringify(result);
  },
  {
    name: "calculate_combined_price",
    description:
      "Calculate the exact combined store price in INR for one or more catalogue products and quantities, " +
      "optionally comparing the total against a budget. Reports total, remaining or exceeded amount, and stock sufficiency without modifying inventory.",
    schema: calculateCombinedPriceSchema,
  }
);

export const coreStoreTools = [
  searchProductTool,
  filterProductsTool,
  checkStockTool,
];

export const allStoreTools = [
  ...coreStoreTools,
  calculateCombinedPriceTool,
];
