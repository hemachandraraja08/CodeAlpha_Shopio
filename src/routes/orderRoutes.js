const express = require('express');
const orderController = require('../controllers/orderController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.post('/', orderController.createOrder);
router.get('/', orderController.listMyOrders);
router.get('/:id', orderController.getMyOrder);

module.exports = router;

