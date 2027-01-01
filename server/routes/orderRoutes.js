const express = require("express");
const CartItem = require("../models/CartItem");
const Order = require("../models/Order");
const { protect } = require("../middleware/authMiddleware");
const { MAX_LINES, PreviewError, objectIdValid, onlyFields, buildPreview } = require("../services/checkoutPreview");
const router = express.Router();

router.post("/preview", protect, async (req,res,next) => {
  try {
    if (!onlyFields(req.body || {}, [])) return res.status(400).json({message:"Preview accepts no client prices, address, payment or owner fields"});
    const cart = await CartItem.find({user:req.user._id}).limit(MAX_LINES + 1).populate("product");
    const preview = buildPreview(cart);
    res.set("Cache-Control","no-store").json(preview);
  } catch (error) {
    if (error instanceof PreviewError) return res.status(error.status).json({message:error.message});
    next(error);
  }
});

router.post("/", protect, (req,res) => {
  // No stock reservation transaction, payment confirmation, shipping or tax
  // policy has been verified. No live order writes, even on authenticated call.
  res.status(503).json({message:"Order placement disabled. Use /orders/preview for an estimate.",orderCreated:false,paymentStatus:"not_requested"});
});

router.get("/", protect, async (req,res,next) => {
  try {
    const orders=await Order.find({user:req.user._id}).sort("-createdAt").limit(50);
    res.set("Cache-Control","no-store").json(orders);
  } catch (error) { next(error); }
});

router.get("/:id", protect, async (req,res,next) => {
  try {
    if(!objectIdValid(req.params.id)) return res.status(400).json({message:"Invalid order ID"});
    const order=await Order.findOne({_id:req.params.id,user:req.user._id});
    if (!order) return res.status(404).json({message:"Order not found"});
    res.set("Cache-Control","no-store").json(order);
  } catch(error){ next(error); }
});
module.exports = router;
