const express = require('express');
const ctrl = require('../controllers/cartController');

const router = express.Router();

// The cart itself lives on the phone; the server only prices it.
router.post('/compare', ctrl.compare);

module.exports = router;
