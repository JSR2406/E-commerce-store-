const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const crypto = require("node:crypto");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "synthetic-test-key-only-0123456789abcdef";
process.env.CLIENT_ORIGIN = "http://localhost:5173";

const store = {
  users: [],
  products: [],
  cartItems: [],
  orders: [],
};

const resetStore = () => {
  store.users = [];
  store.products = [];
  store.cartItems = [];
  store.orders = [];
};

const createId = () => crypto.randomBytes(12).toString("hex");

const clone = (value) => JSON.parse(JSON.stringify(value));

const regexMatch = (value, regex) => {
  if (!regex) return true;
  return regex.test(String(value || ""));
};

const matchesQuery = (record, query = {}) => {
  if (query.$or) {
    return query.$or.some((part) =>
      Object.entries(part).every(([key, condition]) => {
        if (condition && condition.$regex) {
          return regexMatch(record[key], new RegExp(condition.$regex, condition.$options || ""));
        }

        return record[key] === condition;
      })
    );
  }

  return Object.entries(query).every(([key, value]) => record[key] === value);
};

const makeArrayQuery = (items, { populateProducts = false } = {}) => {
  let current = [...items];

  const api = {
    sort(sortValue) {
      if (sortValue && sortValue.updatedAt) {
        current.sort((left, right) => {
          const leftTime = new Date(left.updatedAt || 0).getTime();
          const rightTime = new Date(right.updatedAt || 0).getTime();
          return sortValue.updatedAt < 0 ? rightTime - leftTime : leftTime - rightTime;
        });
      }

      if (sortValue === "-createdAt") {
        current.sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0));
      }

      return api;
    },
    skip(count) {
      current = current.slice(count);
      return api;
    },
    limit(count) {
      current = current.slice(0, count);
      return api;
    },
    populate() {
      if (populateProducts) {
        current = current.map((item) => {
          const product = store.products.find((candidate) => candidate._id === item.product);
          return {
            ...clone(item),
            product: clone(product),
          };
        });
      }

      return api;
    },
    then(resolve, reject) {
      return Promise.resolve(clone(current)).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve(clone(current)).catch(reject);
    },
  };

  return api;
};

const attachUserMethods = (user) => {
  user.matchPassword = async (enteredPassword) => enteredPassword === user.password;
  return user;
};

const createUserRecord = (payload) => {
  const user = attachUserMethods({
    _id: createId(),
    username: payload.username,
    email: payload.email,
    password: payload.password,
    firstName: payload.firstName || "",
    lastName: payload.lastName || "",
    role: payload.role || "customer",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  store.users.push(user);
  return user;
};

const createProductRecord = (payload) => {
  const product = {
    _id: createId(),
    name: payload.name,
    description: payload.description,
    price: payload.price,
    imageUrl: payload.imageUrl,
    category: payload.category,
    stockQuantity: payload.stockQuantity,
    artist: payload.artist || "Apparel Artisan Studio",
    sizes: payload.sizes || ["S", "M", "L", "XL"],
    colors: payload.colors || ["Sand", "Ink", "Clay"],
    rating: payload.rating ?? 4.8,
    numReviews: payload.numReviews ?? 0,
    isFeatured: payload.isFeatured ?? false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    save: async function save() {
      Object.assign(this, { updatedAt: new Date().toISOString() });
      return this;
    },
  };
  store.products.push(product);
  return product;
};

const createCartItemRecord = (payload) => {
  const existing = store.cartItems.find(
    (item) => item.user === payload.user && item.product === payload.product
  );

  if (existing) {
    existing.quantity = payload.quantity;
    existing.updatedAt = new Date().toISOString();
    return existing;
  }

  const cartItem = {
    _id: createId(),
    user: payload.user,
    product: payload.product,
    quantity: payload.quantity,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    save: async function save() {
      this.updatedAt = new Date().toISOString();
      return this;
    },
    populate: async function populate() {
      return {
        ...clone(this),
        product: clone(store.products.find((candidate) => candidate._id === this.product)),
      };
    },
  };

  store.cartItems.push(cartItem);
  return cartItem;
};

const createOrderRecord = (payload) => {
  const order = {
    _id: createId(),
    user: payload.user,
    items: clone(payload.items),
    shippingAddress: clone(payload.shippingAddress),
    subtotal: payload.subtotal,
    status: payload.status || "Processing",
    placedAt: payload.placedAt || new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  store.orders.push(order);
  return order;
};

const fakeUserModel = {
  async create(payload) {
    if (Array.isArray(payload)) {
      return payload.map((item) => createUserRecord(item));
    }

    return createUserRecord(payload);
  },
  async findOne(query) {
    if (query?.$or) {
      return (
        store.users.find((user) =>
          query.$or.some((part) => Object.entries(part).every(([key, value]) => user[key] === value))
        ) || null
      );
    }

    return store.users.find((user) => Object.entries(query || {}).every(([key, value]) => user[key] === value)) || null;
  },
  findById(id) {
    const user = store.users.find((candidate) => candidate._id === id) || null;
    return {
      async select() {
        return user ? attachUserMethods({ ...clone(user) }) : null;
      },
    };
  },
  async deleteMany() {
    store.users = [];
  },
};

const fakeProductModel = {
  async create(payload) {
    return createProductRecord(payload);
  },
  find(query = {}) {
    const filtered = store.products.filter((product) => matchesQuery(product, query));
    let list = filtered;
    return {
      sort(sortValue) {
        if (sortValue === "-createdAt") {
          list = [...list].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
        }

        return this;
      },
      skip(count) {
        list = list.slice(count);
        return this;
      },
      limit(count) {
        list = list.slice(0, count);
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve(clone(list)).then(resolve, reject);
      },
    };
  },
  async findById(id) {
    const product = store.products.find((candidate) => candidate._id === id) || null;
    if (!product) return null;

    return {
      ...product,
      save: async function save() {
        Object.assign(product, this);
        product.updatedAt = new Date().toISOString();
        return product;
      },
    };
  },
  async countDocuments(query = {}) {
    return store.products.filter((product) => matchesQuery(product, query)).length;
  },
  async deleteOne(query = {}) {
    const index = store.products.findIndex((product) => matchesQuery(product, query));
    if (index >= 0) {
      store.products.splice(index, 1);
    }
  },
  async deleteMany() {
    store.products = [];
  },
};

const fakeCartItemModel = {
  find(query = {}) {
    const filtered = store.cartItems.filter((item) => matchesQuery(item, query));
    return makeArrayQuery(filtered, { populateProducts: true });
  },
  async findOne(query = {}) {
    return store.cartItems.find((item) => matchesQuery(item, query)) || null;
  },
  async findOneAndUpdate(query = {}, update = {}, options = {}) {
    let item = store.cartItems.find((candidate) => matchesQuery(candidate, query));

    if (!item && options.upsert) {
      item = createCartItemRecord(update);
    } else if (item) {
      Object.assign(item, update, { updatedAt: new Date().toISOString() });
    }

    return item;
  },
  async findOneAndDelete(query = {}) {
    const index = store.cartItems.findIndex((candidate) => matchesQuery(candidate, query));
    if (index === -1) return null;
    const [deleted] = store.cartItems.splice(index, 1);
    return deleted;
  },
  async deleteMany(query = {}) {
    store.cartItems = store.cartItems.filter((item) => !matchesQuery(item, query));
  },
};

const fakeOrderModel = {
  async create(payload) {
    return createOrderRecord(payload);
  },
  find(query = {}) {
    const filtered = store.orders.filter((order) => matchesQuery(order, query));
    return makeArrayQuery(filtered);
  },
  async findOne(query = {}) {
    return store.orders.find((order) => matchesQuery(order, query)) || null;
  },
  async deleteMany() {
    store.orders = [];
  },
};

const modelPaths = {
  "../models/User": fakeUserModel,
  "../models/Product": fakeProductModel,
  "../models/CartItem": fakeCartItemModel,
  "../models/Order": fakeOrderModel,
};

for (const [relativePath, replacement] of Object.entries(modelPaths)) {
  require.cache[require.resolve(relativePath, { paths: [__dirname] })] = {
    id: relativePath,
    filename: relativePath,
    loaded: true,
    exports: replacement,
  };
}

const app = require("../app");

const { createToken } = require("../middleware/tokenPolicy");

test.beforeEach(() => {
  resetStore();
});

test("auth, catalog, cart and preview flow works without order writes", async () => {
  const registerResponse = await request(app).post("/api/auth/register").send({
    username: "demo-user",
    email: "demo@apparelartisan.dev",
    password: "Password123!",
    firstName: "Demo",
    lastName: "User",
  });

  assert.equal(registerResponse.statusCode, 201);
  assert.ok(registerResponse.body.token);
  assert.equal(registerResponse.body.username, "demo-user");

  const loginResponse = await request(app).post("/api/auth/login").send({
    email: "demo@apparelartisan.dev",
    password: "Password123!",
  });

  assert.equal(loginResponse.statusCode, 200);
  const authToken = loginResponse.body.token;
  assert.ok(authToken);

  const adminUser = createUserRecord({
    username: "demo-admin",
    email: "admin@apparelartisan.dev",
    password: "Password123!",
    firstName: "Demo",
    lastName: "Admin",
    role: "admin",
  });
  const adminToken = createToken(adminUser._id);

  const createProductResponse = await request(app)
    .post("/api/products")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({
      name: "Canvas Halo Tee",
      description: "Heavyweight tee with a soft hand-feel.",
      price: 34,
      imageUrl: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=1200&q=80",
      category: "T-Shirts",
      stockQuantity: 12,
      artist: "Mira Stone",
      isFeatured: true,
    });

  assert.equal(createProductResponse.statusCode, 201);
  assert.equal(createProductResponse.body.name, "Canvas Halo Tee");
  const productId = createProductResponse.body._id;

  const productsResponse = await request(app).get("/api/products");
  assert.equal(productsResponse.statusCode, 200);
  assert.equal(productsResponse.body.total, 1);
  assert.equal(productsResponse.body.items[0]._id, productId);

  const cartResponse = await request(app)
    .post("/api/cart")
    .set("Authorization", `Bearer ${authToken}`)
    .send({ productId, quantity: 2 });

  assert.equal(cartResponse.statusCode, 201);
  assert.equal(cartResponse.body.quantity, 2);

  const cartListResponse = await request(app)
    .get("/api/cart")
    .set("Authorization", `Bearer ${authToken}`);

  assert.equal(cartListResponse.statusCode, 200);
  assert.equal(cartListResponse.body.length, 1);

  const cartItemId = cartListResponse.body[0]._id;

  const updateCartResponse = await request(app)
    .put(`/api/cart/${cartItemId}`)
    .set("Authorization", `Bearer ${authToken}`)
    .send({ quantity: 3 });

  assert.equal(updateCartResponse.statusCode, 200);
  assert.equal(updateCartResponse.body.quantity, 3);

  const previewResponse = await request(app)
    .post("/api/orders/preview")
    .set("Authorization", "Bearer " + authToken)
    .send({});
  assert.equal(previewResponse.statusCode, 200);
  assert.equal(previewResponse.body.subtotalCents,10200);
  assert.equal(previewResponse.body.orderCreated,false);
  assert.equal(previewResponse.body.paymentStatus,"not_requested");
  assert.equal(previewResponse.body.totalDueCents,null);
  assert.equal(store.orders.length,0);
  assert.equal(store.cartItems[0].quantity,3);

  const orderResponse = await request(app).post("/api/orders").set("Authorization","Bearer "+authToken).send({});
  assert.equal(orderResponse.statusCode,503);
  assert.equal(store.orders.length,0);
  assert.equal(store.cartItems.length,1);

  const orderListResponse=await request(app).get("/api/orders").set("Authorization","Bearer "+authToken);
  assert.equal(orderListResponse.statusCode,200);
  assert.equal(orderListResponse.body.length,0);

  const rootResponse = await request(app).get("/");
  assert.equal(rootResponse.statusCode, 200);
  assert.equal(rootResponse.body.status, "ok");
});

test("admin guard rejects non-admin users", async () => {
  const user = createUserRecord({
    username: "regular-user",
    email: "user@apparelartisan.dev",
    password: "Password123!",
  });
  const token = createToken(user._id);

  const response = await request(app)
    .post("/api/products")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Denied Item",
      description: "Should not be created.",
      price: 20,
      imageUrl: "https://example.com/image.jpg",
      category: "T-Shirts",
      stockQuantity: 1,
    });

  assert.equal(response.statusCode, 403);
});



test("checkout preview uses current server price and rejects client overrides",async()=>{
  const alice=createUserRecord({username:"fixture-a",email:"fixture-a@example.invalid",password:"synthetic-pass"});
  const bob=createUserRecord({username:"fixture-b",email:"fixture-b@example.invalid",password:"synthetic-pass"});
  const product=createProductRecord({name:"Fixture",price:0.1,stockQuantity:4});
  createCartItemRecord({user:alice._id,product:product._id,quantity:3});
  createCartItemRecord({user:bob._id,product:product._id,quantity:1});
  const auth="Bearer "+createToken(alice._id);
  let result=await request(app).post("/api/orders/preview").set("Authorization",auth).send({});
  assert.equal(result.body.subtotalCents,30);
  product.price=0.2;
  result=await request(app).post("/api/orders/preview").set("Authorization",auth).send({});
  assert.equal(result.body.subtotalCents,60);
  for(const body of [{subtotal:1},{user:bob._id},{shippingAddress:{}},{paymentStatus:"paid"}]){
    assert.equal((await request(app).post("/api/orders/preview").set("Authorization",auth).send(body)).statusCode,400);
  }
  assert.equal(store.orders.length,0);
  assert.equal(store.cartItems.length,2);
  product.stockQuantity=2;
  assert.equal((await request(app).post("/api/orders/preview").set("Authorization",auth).send({})).statusCode,409);
  product.stockQuantity=5; product.price=0.123;
  assert.equal((await request(app).post("/api/orders/preview").set("Authorization",auth).send({})).statusCode,409);
});

test("cart and historical orders are owner-scoped, malformed quantities rejected",async()=>{
  const alice=createUserRecord({username:"fixture-a",email:"fixture-a@example.invalid",password:"synthetic-pass"});
  const bob=createUserRecord({username:"fixture-b",email:"fixture-b@example.invalid",password:"synthetic-pass"});
  const product=createProductRecord({name:"Fixture",price:20,stockQuantity:2});
  const item=createCartItemRecord({user:bob._id,product:product._id,quantity:1});
  const legacy=createOrderRecord({user:bob._id,items:[],shippingAddress:{},subtotal:0});
  const auth="Bearer "+createToken(alice._id);
  for(const quantity of [0,-1,1.5,"1",null,21]){
    assert.equal((await request(app).post("/api/cart").set("Authorization",auth).send({productId:product._id,quantity})).statusCode,400);
  }
  assert.equal((await request(app).post("/api/cart").set("Authorization",auth).send({productId:product._id,quantity:3})).statusCode,409);
  assert.equal((await request(app).put("/api/cart/"+item._id).set("Authorization",auth).send({quantity:1})).statusCode,404);
  assert.equal((await request(app).delete("/api/cart/"+item._id).set("Authorization",auth)).statusCode,404);
  assert.equal((await request(app).get("/api/orders/"+legacy._id).set("Authorization",auth)).statusCode,404);
  assert.equal((await request(app).get("/api/orders").set("Authorization",auth)).body.length,0);
  assert.equal((await request(app).get("/api/orders/"+legacy._id).set("Authorization","Bearer "+createToken(bob._id))).statusCode,200);
});

test("missing and invalid tokens fail closed, no client steering or payment writes",async()=>{
  const user=createUserRecord({username:"fixture-a",email:"fixture-a@example.invalid",password:"synthetic-pass"});
  assert.equal((await request(app).post("/api/orders/preview").send({})).statusCode,401);
  for(const token of ["bad",jwt.sign({id:user._id},process.env.JWT_SECRET)]){
    assert.equal((await request(app).post("/api/orders/preview").set("Authorization","Bearer "+token).send({})).statusCode,401);
  }
  const old=process.env.JWT_SECRET;
  try {
    process.env.JWT_SECRET="short";
    assert.equal((await request(app).post("/api/orders/preview").set("Authorization","Bearer invalid").send({})).statusCode,503);
  } finally { process.env.JWT_SECRET=old; }
  assert.equal(store.orders.length,0);
});

test("catalog rejects malformed and excessive pagination and invalid product IDs", async () => {
  for (const query of ["page=0", "page=-1", "page=1.5", "page=1e3", "page=10001", "limit=0", "limit=51", "limit=2.1", "page=1&page=2", "featured=maybe", "category=" + "c".repeat(101)]) {
    assert.equal((await request(app).get("/api/products?" + query)).statusCode, 400, query);
  }
  const result = await request(app).get("/api/products?page=2&limit=50");
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.page, 2);
  assert.equal((await request(app).get("/api/products/not-an-object-id")).statusCode, 400);
});
