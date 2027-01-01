const jwt = require("jsonwebtoken");
const { objectIdValid } = require("../services/checkoutPreview");
const issuer = "apparel-artisan-api";
const audience = "apparel-artisan-client";

function secret() {
  const value = process.env.JWT_SECRET || "";
  return value.length >= 32 ? value : null;
}

function createToken(id) {
  const key=secret();
  if (!key) throw new Error("Authentication unavailable");
  return jwt.sign({id:String(id)},key,{algorithm:"HS256",issuer,audience,expiresIn:"1h"});
}

function verifyToken(token) {
  const key=secret();
  if (!key || typeof token !== "string" || token.length>4096) throw new Error("Authentication unavailable");
  const decoded=jwt.verify(token,key,{algorithms:["HS256"],issuer,audience});
  if (!decoded || !objectIdValid(decoded.id) || !Number.isFinite(decoded.exp)) throw new Error("Invalid token");
  return decoded.id;
}
module.exports = { secret, createToken, verifyToken };
