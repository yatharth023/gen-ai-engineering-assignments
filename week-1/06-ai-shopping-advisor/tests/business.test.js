import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { products } from "../src/data/products.js";
import {
  normalizeText,
  parseRamGB,
  findProductByName,
  filterProducts,
  checkProductStock,
  calculateCombinedPrice,
} from "../src/services/catalogueService.js";
import {
  searchProductSchema,
  filterProductsSchema,
  checkStockSchema,
  calculateCombinedPriceSchema,
  searchProductTool,
  filterProductsTool,
  checkStockTool,
  calculateCombinedPriceTool,
} from "../src/tools/shoppingTools.js";

describe("Catalogue integrity", () => {
  it("contains the exact 6 fictional store products", () => {
    assert.equal(products.length, 6);
    assert.deepEqual(
      products.map((p) => p.name),
      [
        "Lenovo IdeaPad",
        "ASUS Vivobook",
        "MacBook Air",
        "Dell Inspiron",
        "Logitech Mouse",
        "Mechanical Keyboard",
      ]
    );
  });
});

describe("Helper functions", () => {
  it("normalizes case and extra whitespace", () => {
    assert.equal(normalizeText("  MacBook   Air  "), "macbook air");
    assert.equal(normalizeText("ASUS\tVIVOBOOK"), "asus vivobook");
    assert.equal(normalizeText(123), "");
  });

  it("parses RAM strings safely", () => {
    assert.equal(parseRamGB("16GB"), 16);
    assert.equal(parseRamGB("8 gb"), 8);
    assert.equal(parseRamGB("0GB"), null);
    assert.equal(parseRamGB(undefined), null);
    assert.equal(parseRamGB("unknown"), null);
  });
});

describe("1. findProductByName", () => {
  it("finds MacBook Air ignoring case and whitespace", () => {
    const res = findProductByName("   macbook   air ");
    assert.equal(res.found, true);
    assert.equal(res.product.name, "MacBook Air");
    assert.equal(res.product.price, 90000);
    assert.equal(res.product.currency, "INR");
    assert.equal(res.product.stock, 3);
    assert.equal(res.product.ram, "16GB");
    assert.equal(res.product.inStock, true);
  });

  it("returns accessory product without RAM field", () => {
    const res = findProductByName("Logitech Mouse");
    assert.equal(res.found, true);
    assert.equal(res.product.price, 1500);
    assert.equal(res.product.ram, undefined);
  });

  it("returns clear not-found result for unknown product", () => {
    const res = findProductByName("HP Pavilion");
    assert.equal(res.found, false);
    assert.match(res.message, /not found/i);
  });

  it("rejects empty or invalid product name", () => {
    const res = findProductByName("   ");
    assert.equal(res.found, false);
    assert.ok(res.error);
  });
});

describe("2. filterProducts", () => {
  it("includes Dell Inspiron when maxPrice is exactly 60000 (inclusive)", () => {
    const res = filterProducts({ category: "laptop", maxPrice: 60000 });
    assert.equal(res.valid, true);
    assert.equal(res.count, 3);
    assert.deepEqual(
      res.matches.map((p) => p.name),
      ["Lenovo IdeaPad", "ASUS Vivobook", "Dell Inspiron"]
    );
    const dell = res.matches.find((p) => p.name === "Dell Inspiron");
    assert.equal(dell.inStock, false);
    assert.equal(dell.status, "Out of stock");
  });

  it("filters by both maxPrice and minRamGB", () => {
    const res = filterProducts({ category: "laptop", maxPrice: 60000, minRamGB: 16 });
    assert.equal(res.valid, true);
    assert.deepEqual(
      res.matches.map((p) => p.name),
      ["ASUS Vivobook", "Dell Inspiron"]
    );
  });

  it("handles zero budget cleanly (no matches)", () => {
    const res = filterProducts({ category: "laptop", maxPrice: 0 });
    assert.equal(res.valid, true);
    assert.equal(res.count, 0);
    assert.deepEqual(res.matches, []);
  });

  it("handles price exactly equal to maxPrice", () => {
    const res = filterProducts({ category: "accessories", maxPrice: 1500 });
    assert.equal(res.valid, true);
    assert.deepEqual(res.matches.map((p) => p.name), ["Logitech Mouse"]);
  });

  it("returns empty when RAM requirement is not met", () => {
    const res = filterProducts({ category: "laptop", minRamGB: 32 });
    assert.equal(res.valid, true);
    assert.equal(res.count, 0);
  });

  it("excludes products without RAM field when minRamGB is specified", () => {
    const res = filterProducts({ category: "accessories", minRamGB: 4 });
    assert.equal(res.valid, true);
    assert.equal(res.count, 0);
  });

  it("handles unknown category cleanly", () => {
    const res = filterProducts({ category: "smartphones" });
    assert.equal(res.valid, true);
    assert.equal(res.count, 0);
    assert.ok(res.availableCategories.includes("laptop"));
  });

  it("rejects invalid filter arguments", () => {
    assert.equal(filterProducts({ category: "" }).valid, false);
    assert.equal(filterProducts({ category: "laptop", maxPrice: -100 }).valid, false);
    assert.equal(filterProducts({ category: "laptop", maxPrice: Infinity }).valid, false);
    assert.equal(filterProducts({ category: "laptop", minRamGB: 0 }).valid, false);
    assert.equal(filterProducts({ category: "laptop", minRamGB: -8 }).valid, false);
    assert.equal(filterProducts({ category: "laptop", minRamGB: NaN }).valid, false);
  });
});

describe("3. checkProductStock", () => {
  it("reports Dell Inspiron as out of stock with 0 quantity", () => {
    const res = checkProductStock("dell inspiron");
    assert.equal(res.found, true);
    assert.equal(res.stock, 0);
    assert.equal(res.inStock, false);
    assert.equal(res.status, "Out of stock");
  });

  it("reports ASUS Vivobook as in stock with quantity 5", () => {
    const res = checkProductStock("ASUS Vivobook");
    assert.equal(res.found, true);
    assert.equal(res.stock, 5);
    assert.equal(res.inStock, true);
    assert.equal(res.status, "In stock");
  });

  it("returns not-found for unknown product", () => {
    const res = checkProductStock("iPad Pro");
    assert.equal(res.found, false);
  });
});

describe("Bonus: calculateCombinedPrice", () => {
  it("calculates exact combined price and remaining budget without mutating stock", () => {
    const res = calculateCombinedPrice({
      items: [
        { productName: "ASUS Vivobook", quantity: 1 },
        { productName: "Logitech Mouse", quantity: 1 },
        { productName: "Mechanical Keyboard", quantity: 1 },
      ],
      budget: 60000,
    });
    assert.equal(res.valid, true);
    assert.equal(res.totalPrice, 60000);
    assert.equal(res.withinBudget, true);
    assert.equal(res.remainingBudget, 0);
    assert.equal(res.exceededBy, 0);
    assert.equal(res.allItemsAvailable, true);
    // Confirm original stock was not mutated
    assert.equal(products.find((p) => p.name === "ASUS Vivobook").stock, 5);
  });

  it("reports exceeded amount when over budget", () => {
    const res = calculateCombinedPrice({
      items: [
        { productName: "ASUS Vivobook", quantity: 1 },
        { productName: "Mechanical Keyboard", quantity: 2 },
      ],
      budget: 60000,
    });
    assert.equal(res.valid, true);
    assert.equal(res.totalPrice, 62000);
    assert.equal(res.withinBudget, false);
    assert.equal(res.exceededBy, 2000);
  });

  it("flags out-of-stock item as insufficient stock", () => {
    const res = calculateCombinedPrice({
      items: [{ productName: "Dell Inspiron", quantity: 1 }],
    });
    assert.equal(res.valid, true);
    assert.equal(res.allItemsAvailable, false);
  });

  it("rejects unknown products and invalid quantities", () => {
    assert.equal(
      calculateCombinedPrice({ items: [{ productName: "Ghost Laptop", quantity: 1 }] }).valid,
      false
    );
    assert.equal(
      calculateCombinedPrice({ items: [{ productName: "ASUS Vivobook", quantity: 0 }] }).valid,
      false
    );
    assert.equal(
      calculateCombinedPrice({ items: [{ productName: "ASUS Vivobook", quantity: 1.5 }] }).valid,
      false
    );
    assert.equal(
      calculateCombinedPrice({ items: [], budget: 1000 }).valid,
      false
    );
    assert.equal(
      calculateCombinedPrice({ items: [{ productName: "ASUS Vivobook", quantity: 1 }], budget: -5 }).valid,
      false
    );
  });
});

describe("Zod schemas & LangChain tool definitions", () => {
  it("validates search_product schema", () => {
    assert.equal(searchProductSchema.safeParse({ productName: "MacBook Air" }).success, true);
    assert.equal(searchProductSchema.safeParse({ productName: "   " }).success, false);
    assert.equal(searchProductSchema.safeParse({}).success, false);
  });

  it("validates filter_products schema", () => {
    assert.equal(filterProductsSchema.safeParse({ category: "laptop" }).success, true);
    assert.equal(
      filterProductsSchema.safeParse({ category: "laptop", maxPrice: 0, minRamGB: 16 }).success,
      true
    );
    assert.equal(
      filterProductsSchema.safeParse({ category: "laptop", maxPrice: -1 }).success,
      false
    );
    assert.equal(
      filterProductsSchema.safeParse({ category: "laptop", maxPrice: Infinity }).success,
      false
    );
    assert.equal(
      filterProductsSchema.safeParse({ category: "laptop", minRamGB: 0 }).success,
      false
    );
    assert.equal(
      filterProductsSchema.safeParse({ category: "laptop", minRamGB: -8 }).success,
      false
    );
    assert.equal(filterProductsSchema.safeParse({ category: "" }).success, false);
  });

  it("validates check_stock schema", () => {
    assert.equal(checkStockSchema.safeParse({ productName: "Dell Inspiron" }).success, true);
    assert.equal(checkStockSchema.safeParse({ productName: "" }).success, false);
  });

  it("validates calculate_combined_price schema", () => {
    assert.equal(
      calculateCombinedPriceSchema.safeParse({
        items: [{ productName: "ASUS Vivobook", quantity: 1 }],
        budget: 60000,
      }).success,
      true
    );
    assert.equal(
      calculateCombinedPriceSchema.safeParse({
        items: [{ productName: "ASUS Vivobook", quantity: 0 }],
      }).success,
      false
    );
    assert.equal(
      calculateCombinedPriceSchema.safeParse({
        items: [{ productName: "ASUS Vivobook", quantity: 1.5 }],
      }).success,
      false
    );
    assert.equal(
      calculateCombinedPriceSchema.safeParse({ items: [] }).success,
      false
    );
  });

  it("exposes exact required tool names and invokes cleanly", async () => {
    assert.equal(searchProductTool.name, "search_product");
    assert.equal(filterProductsTool.name, "filter_products");
    assert.equal(checkStockTool.name, "check_stock");
    assert.equal(calculateCombinedPriceTool.name, "calculate_combined_price");

    const parsedSearch = JSON.parse(await searchProductTool.invoke({ productName: "MacBook Air" }));
    assert.equal(parsedSearch.product.price, 90000);

    const parsedFilter = JSON.parse(
      await filterProductsTool.invoke({ category: "laptop", maxPrice: 60000 })
    );
    assert.equal(parsedFilter.count, 3);

    const parsedStock = JSON.parse(await checkStockTool.invoke({ productName: "Dell Inspiron" }));
    assert.equal(parsedStock.stock, 0);
    assert.equal(parsedStock.inStock, false);

    const parsedBundle = JSON.parse(
      await calculateCombinedPriceTool.invoke({
        items: [
          { productName: "Lenovo IdeaPad", quantity: 1 },
          { productName: "Logitech Mouse", quantity: 1 },
        ],
        budget: 50000,
      })
    );
    assert.equal(parsedBundle.totalPrice, 46500);
    assert.equal(parsedBundle.remainingBudget, 3500);
  });
});
