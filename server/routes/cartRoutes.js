const express = require("express");
const CartItem = require("../models/CartItem");
const Product = require("../models/Product");
const { protect } = require("../middleware/authMiddleware");
const { objectIdValid, quantityValid, onlyFields, available, MAX_LINES } = require("../services/checkoutPreview");

const router = express.Router();

const populateCart = (query) => query.populate("product", "name price imageUrl category stockQuantity rating");

router.get("/", protect, async (req, res, next) => {
  try {
    const cart = await populateCart(
      CartItem.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(MAX_LINES + 1)
    );
    if (cart.length > MAX_LINES) return res.status(409).json({ message: "Cart exceeds preview limit" });
    res.json(cart);
  } catch (error) {
    next(error);
  }
});

router.post("/", protect, async (req, res, next) => {
  try {
    if (!onlyFields(req.body, ["productId", "quantity"])) return res.status(400).json({ message: "Invalid cart fields" });
    const { productId, quantity = 1 } = req.body;

    if (!objectIdValid(productId) || !quantityValid(quantity)) {
      return res.status(400).json({ message: "productId and a positive quantity are required" });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const current = await CartItem.findOne({ user: req.user._id, product: productId });
    const nextQuantity = (current?.quantity || 0) + quantity;
    if (!available(nextQuantity, product.stockQuantity)) return res.status(409).json({ message: "Cart quantity exceeds current availability" });

    const cartItem = await CartItem.findOneAndUpdate(
      { user: req.user._id, product: productId },
      { user: req.user._id, product: productId, quantity: nextQuantity },
      { upsert: true, new: true, runValidators: true }
    );

    await cartItem.populate("product", "name price imageUrl category stockQuantity rating");
    res.status(201).json(cartItem);
  } catch (error) {
    next(error);
  }
});

router.put("/:itemId", protect, async (req, res, next) => {
  try {
    if (!objectIdValid(req.params.itemId) || !onlyFields(req.body, ["quantity"])) return res.status(400).json({message:"Invalid cart fields"});
    const { quantity } = req.body;
    if (!quantityValid(quantity)) {
      return res.status(400).json({ message: "Quantity must be at least 1" });
    }

    const cartItem = await CartItem.findOne({ _id: req.params.itemId, user: req.user._id });
    if (!cartItem) {
      return res.status(404).json({ message: "Cart item not found" });
    }

    const product = await Product.findById(cartItem.product);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (!available(quantity, product.stockQuantity)) return res.status(409).json({ message:"Cart quantity exceeds current availability" });
    cartItem.quantity = quantity;
    await cartItem.save();
    await cartItem.populate("product", "name price imageUrl category stockQuantity rating");
    res.json(cartItem);
  } catch (error) {
    next(error);
  }
});

router.delete("/:itemId", protect, async (req, res, next) => {
  try {
    if (!objectIdValid(req.params.itemId)) return res.status(400).json({message:"Invalid cart item ID"});
    const deleted = await CartItem.findOneAndDelete({ _id: req.params.itemId, user: req.user._id });
    if (!deleted) {
      return res.status(404).json({ message: "Cart item not found" });
    }

    res.json({ message: "Cart item removed" });
  } catch (error) {
    next(error);
  }
});

router.delete("/", protect, async (req, res, next) => {
  try {
    await CartItem.deleteMany({ user: req.user._id });
    res.json({ message: "Cart cleared" });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

