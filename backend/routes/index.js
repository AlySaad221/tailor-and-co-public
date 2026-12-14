// Version 1 of the API, mounted at /api/v1.
// Permissions are enforced here, on the server: protect = logged in, authorize(...) = allowed roles.
const express = require("express");
const { protect, authorize, optionalAuth } = require("../middleware/auth.middleware");
const { authLimiter } = require("../middleware/security.middleware");
const upload = require("../middleware/upload.middleware");

const auth = require("../controllers/auth.controller");
const users = require("../controllers/user.controller");
const categories = require("../controllers/category.controller");
const products = require("../controllers/product.controller");
const orders = require("../controllers/order.controller");
const notifications = require("../controllers/notification.controller");
const stats = require("../controllers/stats.controller");
const reports = require("../controllers/report.controller");
const uploads = require("../controllers/upload.controller");
const recommendations = require("../controllers/recommendation.controller");

const router = express.Router();
const staff = authorize("admin", "staff");
const admin = authorize("admin");

// auth
router.post("/auth/register", authLimiter, auth.register);
router.post("/auth/login", authLimiter, auth.login);
router.post("/auth/refresh", auth.refresh);
router.post("/auth/logout", auth.logout);
router.get("/auth/me", protect, auth.me);

// users (super admin)
router.get("/users", protect, admin, users.list);
router.patch("/users/:id/role", protect, admin, users.updateRole);

// categories
router.get("/categories", categories.list);
router.post("/categories", protect, admin, categories.create);
router.patch("/categories/:id", protect, admin, categories.update);
router.delete("/categories/:id", protect, admin, categories.remove);

// products
router.get("/products", products.list);
router.get("/products/:id/similar", recommendations.similar);
router.get("/products/:id", products.get);
router.post("/products", protect, staff, products.create);
router.patch("/products/:id", protect, staff, products.update);
router.delete("/products/:id", protect, admin, products.remove);

// orders
router.post("/orders", protect, orders.create);
router.get("/orders/mine", protect, orders.mine);
router.patch("/orders/:id/cancel", protect, orders.cancelMine);
router.get("/orders", protect, staff, orders.list);
router.patch("/orders/:id/status", protect, staff, orders.updateStatus);

// notifications (real-time copies arrive over the WebSocket)
router.get("/notifications", protect, notifications.mine);
router.patch("/notifications/read-all", protect, notifications.markAllRead);
router.patch("/notifications/:id/read", protect, notifications.markRead);

// dashboard + background reports
router.get("/stats/overview", protect, staff, stats.overview);
router.get("/reports", protect, staff, reports.list);
router.post("/reports", protect, staff, reports.generate);
router.get("/reports/jobs/:id", protect, staff, reports.jobStatus);

// cloud file upload
router.post("/uploads/image", protect, staff, upload.single("image"), uploads.image);

// recommendation system
router.get("/recommendations", optionalAuth, recommendations.forUser);
router.get("/recommendations/info", recommendations.info);

module.exports = router;
