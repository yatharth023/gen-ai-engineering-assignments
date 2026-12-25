import { products } from "../data/products.js";

/**
 * Normalize text for case- and whitespace-insensitive comparisons.
 * Example: "  MacBook   Air " -> "macbook air"
 */
export function normalizeText(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Safely parse RAM strings such as "16GB", "8 GB", or "32gb" into a number in GB.
 * Returns null if missing or not parseable.
 */
export function parseRamGB(ramValue) {
  if (typeof ramValue !== "string") {
    return null;
  }
  const match = ramValue.trim().match(/^(\d+(?:\.\d+)?)\s*gb$/i);
  if (!match) {
    return null;
  }
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Format a product object with explicit currency and stock status fields.
 */
function formatProduct(product) {
  const inStock = product.stock > 0;
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: product.price,
    currency: "INR",
    stock: product.stock,
    inStock,
    status: inStock ? "In stock" : "Out of stock",
    ...(product.ram ? { ram: product.ram, ramGB: parseRamGB(product.ram) } : {}),
  };
}

/**
 * 1. Product lookup by name (case- and whitespace-insensitive).
 */
export function findProductByName(productName) {
  const normalizedQuery = normalizeText(productName);

  if (!normalizedQuery) {
    return {
      found: false,
      error: "Product name must be a non-empty string.",
      message: "Please provide a valid product name to look up.",
    };
  }

  const product = products.find(
    (item) => normalizeText(item.name) === normalizedQuery
  );

  if (!product) {
    return {
      found: false,
      query: productName.trim(),
      message: `Product "${productName.trim()}" was not found in the store catalogue.`,
    };
  }

  return {
    found: true,
    product: formatProduct(product),
  };
}

/**
 * 2. Filter products by category with optional inclusive maxPrice and minRamGB.
 */
export function filterProducts({ category, maxPrice, minRamGB } = {}) {
  const normalizedCategory = normalizeText(category);

  if (!normalizedCategory) {
    return {
      valid: false,
      error: "Category must be a non-empty string.",
      matches: [],
      count: 0,
    };
  }

  if (maxPrice !== undefined) {
    if (typeof maxPrice !== "number" || !Number.isFinite(maxPrice) || maxPrice < 0) {
      return {
        valid: false,
        error: "maxPrice must be a finite, non-negative number.",
        matches: [],
        count: 0,
      };
    }
  }

  if (minRamGB !== undefined) {
    if (typeof minRamGB !== "number" || !Number.isFinite(minRamGB) || minRamGB <= 0) {
      return {
        valid: false,
        error: "minRamGB must be a finite, positive number.",
        matches: [],
        count: 0,
      };
    }
  }

  const availableCategories = [...new Set(products.map((p) => p.category))];
  const categoryMatches = products.filter(
    (item) => normalizeText(item.category) === normalizedCategory
  );

  if (categoryMatches.length === 0) {
    return {
      valid: true,
      category: category.trim(),
      availableCategories,
      filtersApplied: {
        category: normalizedCategory,
        ...(maxPrice !== undefined ? { maxPrice } : {}),
        ...(minRamGB !== undefined ? { minRamGB } : {}),
      },
      count: 0,
      matches: [],
      message: `No products found in category "${category.trim()}". Available categories: ${availableCategories.join(", ")}.`,
    };
  }

  const matches = categoryMatches
    .filter((item) => {
      if (maxPrice !== undefined && item.price > maxPrice) {
        return false;
      }
      if (minRamGB !== undefined) {
        const ramGB = parseRamGB(item.ram);
        if (ramGB === null || ramGB < minRamGB) {
          return false;
        }
      }
      return true;
    })
    .map(formatProduct);

  return {
    valid: true,
    category: normalizedCategory,
    filtersApplied: {
      category: normalizedCategory,
      ...(maxPrice !== undefined ? { maxPrice } : {}),
      ...(minRamGB !== undefined ? { minRamGB } : {}),
    },
    count: matches.length,
    matches,
    ...(matches.length === 0
      ? { message: "No products matched all specified filters." }
      : {}),
  };
}

/**
 * 3. Stock lookup by product name.
 */
export function checkProductStock(productName) {
  const lookup = findProductByName(productName);

  if (!lookup.found) {
    return {
      found: false,
      ...(lookup.error ? { error: lookup.error } : {}),
      message: lookup.message,
    };
  }

  const { name, stock, inStock, status } = lookup.product;

  return {
    found: true,
    productName: name,
    stock,
    inStock,
    status,
    message: inStock
      ? `${name} is in stock with ${stock} unit(s) available.`
      : `${name} is currently out of stock (0 units available).`,
  };
}

/**
 * Optional bonus: Calculate combined price of selected items against an optional budget.
 * Never mutates the catalogue or stock.
 */
export function calculateCombinedPrice({ items, budget } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      valid: false,
      error: "items must be a non-empty array of { productName, quantity }.",
    };
  }

  if (budget !== undefined) {
    if (typeof budget !== "number" || !Number.isFinite(budget) || budget < 0) {
      return {
        valid: false,
        error: "budget must be a finite, non-negative number.",
      };
    }
  }

  const lineItems = [];
  let totalPrice = 0;

  for (const entry of items) {
    if (!entry || typeof entry !== "object") {
      return {
        valid: false,
        error: "Each item must be an object with productName and quantity.",
      };
    }

    const { productName, quantity } = entry;

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return {
        valid: false,
        error: `Quantity for "${String(productName ?? "")}" must be a positive integer.`,
      };
    }

    const lookup = findProductByName(productName);
    if (!lookup.found) {
      return {
        valid: false,
        error: lookup.message,
      };
    }

    const { name, price, stock, inStock, status } = lookup.product;
    const subtotal = price * quantity;
    totalPrice += subtotal;

    lineItems.push({
      productName: name,
      quantity,
      unitPrice: price,
      subtotal,
      stock,
      inStock,
      status,
      sufficientStock: stock >= quantity,
    });
  }

  const allItemsAvailable = lineItems.every((item) => item.sufficientStock);

  const result = {
    valid: true,
    currency: "INR",
    items: lineItems,
    totalPrice,
    allItemsAvailable,
    note: "Catalogue and stock were not modified.",
  };

  if (budget !== undefined) {
    const difference = budget - totalPrice;
    result.budget = budget;
    result.withinBudget = totalPrice <= budget;
    if (difference >= 0) {
      result.remainingBudget = difference;
      result.exceededBy = 0;
    } else {
      result.remainingBudget = 0;
      result.exceededBy = Math.abs(difference);
    }
  }

  return result;
}
