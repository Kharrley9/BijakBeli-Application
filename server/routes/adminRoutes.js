const express = require('express');
const ctrl = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

// In-app admin. Every route needs an admin account (see scripts/createAdmin.js).
const router = express.Router();
router.use(protect, authorize('admin'));

router.get('/products', ctrl.listProducts);
router.put('/products/:id', ctrl.updateProduct);
router.post('/products/:id/photo', ctrl.setPhoto);
router.delete('/products/:id/photo', ctrl.restorePhoto);

module.exports = router;
