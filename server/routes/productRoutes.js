const express = require("express");
const Product = require("../models/Product");
const { protect, admin } = require("../middleware/authMiddleware");
const { onlyFields, priceCents, objectIdValid } = require("../services/checkoutPreview");
const productFields=["name","description","price","imageUrl","category","stockQuantity","artist","sizes","colors","rating","numReviews","isFeatured"];
const boundedPositiveInteger = (value, max) => {
  if (typeof value !== "number" && (typeof value !== "string" || !/^[1-9][0-9]*$/.test(value))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 1 && number <= max ? number : null;
};
function validProductFields(body) {
  if (!onlyFields(body,productFields)) return false;
  try { if (body.price !== undefined) priceCents(body.price); } catch { return false; }
  if (body.stockQuantity !== undefined && (!Number.isSafeInteger(body.stockQuantity) || body.stockQuantity<0 || body.stockQuantity>1000000)) return false;
  return true;
}

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const {
      q = "",
      category,
      sort = "-createdAt",
      page = 1,
      limit = 12,
      featured,
    } = req.query;

    const filter = {};
    if (typeof q !== "string" || q.length > 100 || (category !== undefined && (typeof category !== "string" || category.length > 100)) || (featured !== undefined && featured !== "true" && featured !== "false")) return res.status(400).json({message:"Invalid filter"});
    const pageNumber = boundedPositiveInteger(page, 10000);
    const pageSize = boundedPositiveInteger(limit, 50);
    if (pageNumber === null || pageSize === null) return res.status(400).json({message:"Invalid pagination"});
    if (!["-createdAt","createdAt","price","-price","name","-name","rating","-rating"].includes(sort)) return res.status(400).json({message:"Invalid sort"});
    if (q) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { description: { $regex: escaped, $options: "i" } },
        { artist: { $regex: escaped, $options: "i" } },
      ];
    }

    if (category) {
      filter.category = category;
    }

    if (featured === "true") {
      filter.isFeatured = true;
    }

    const [items, total] = await Promise.all([
      Product.find(filter)
        .sort(sort)
        .skip((pageNumber - 1) * pageSize)
        .limit(pageSize),
      Product.countDocuments(filter),
    ]);

    res.json({
      items,
      page: pageNumber,
      pages: Math.ceil(total / pageSize),
      total,
    });
  } catch (error) {
    next(error);
  }
});

router.get("/featured", async (req, res, next) => {
  try {
    const products = await Product.find({ isFeatured: true }).sort("-createdAt").limit(6);
    res.json(products);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    if (!objectIdValid(req.params.id)) return res.status(400).json({message:"Invalid product ID"});
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    res.json(product);
  } catch (error) {
    next(error);
  }
});

router.post("/", protect, admin, async (req, res, next) => {
  try {
    if (!validProductFields(req.body) || req.body.price === undefined || req.body.stockQuantity === undefined) return res.status(400).json({message:"Invalid product fields"});
    const product = await Product.create(req.body);
    res.status(201).json(product);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", protect, admin, async (req, res, next) => {
  try {
    if (!objectIdValid(req.params.id)) return res.status(400).json({message:"Invalid product ID"});
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (!validProductFields(req.body)) return res.status(400).json({message:"Invalid product fields"});
    Object.assign(product, req.body);
    const updated = await product.save();
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", protect, admin, async (req, res, next) => {
  try {
    if (!objectIdValid(req.params.id)) return res.status(400).json({message:"Invalid product ID"});
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    await Product.deleteOne({ _id: req.params.id });
    res.json({ message: "Product removed successfully" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

