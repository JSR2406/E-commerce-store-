const express = require("express");
const { createToken, secret } = require("../middleware/tokenPolicy");
const { onlyFields } = require("../services/checkoutPreview");
const User = require("../models/User");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

const validText=(value,min,max)=>typeof value==="string" && value.length>=min && value.length<=max;
const validEmail=value=>validText(value,3,254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

router.post("/register", async (req, res, next) => {
  try {
    if (!secret()) return res.status(503).json({message:"Authentication unavailable"});
    if (!onlyFields(req.body,["username","email","password","firstName","lastName"])) return res.status(400).json({message:"Invalid registration"});
    const { username, email, password, firstName, lastName } = req.body;

    if (!validText(username,3,64) || !validEmail(email) || !validText(password,8,72) ||
        (firstName !== undefined && !validText(firstName,0,64)) || (lastName !== undefined && !validText(lastName,0,64))) {
      return res.status(400).json({ message: "username, email, and password are required" });
    }

    const existingUser = await User.findOne({ $or: [{ username }, { email }] });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    const user = await User.create({
      username,
      email,
      password,
      firstName,
      lastName,
    });

    return res.status(201).json({
      _id: user._id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      token: createToken(user._id),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    if (!secret()) return res.status(503).json({message:"Authentication unavailable"});
    if (!onlyFields(req.body,["email","password"])) return res.status(400).json({message:"Invalid login"});
    const { email, password } = req.body;

    if (!validEmail(email) || !validText(password,1,72)) {
      return res.status(400).json({ message: "email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    return res.json({
      _id: user._id,
      username: user.username,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      token: createToken(user._id),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/me", protect, async (req, res) => {
  res.json(req.user);
});

router.put("/me", protect, async (req, res, next) => {
  try {
    if (!onlyFields(req.body,["username","email","password","firstName","lastName"]) ||
        (req.body.username !== undefined && !validText(req.body.username,3,64)) ||
        (req.body.email !== undefined && !validEmail(req.body.email)) ||
        (req.body.password !== undefined && !validText(req.body.password,8,72)) ||
        (req.body.firstName !== undefined && !validText(req.body.firstName,0,64)) ||
        (req.body.lastName !== undefined && !validText(req.body.lastName,0,64))) {
      return res.status(400).json({message:"Invalid profile fields"});
    }
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.username = req.body.username ?? user.username;
    user.email = req.body.email ?? user.email;
    user.firstName = req.body.firstName ?? user.firstName;
    user.lastName = req.body.lastName ?? user.lastName;

    if (req.body.password) {
      user.password = req.body.password;
    }

    const updated = await user.save();
    res.json({
      _id: updated._id,
      username: updated.username,
      email: updated.email,
      firstName: updated.firstName,
      lastName: updated.lastName,
      role: updated.role,
      token: createToken(updated._id),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

