const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const payments = require('../controllers/paymentController');
const receipts = require('../controllers/receiptController');

const router = express.Router();

router.get('/', asyncHandler(payments.getPayments));
router.post('/generate', asyncHandler(payments.generateRent));
// Money is added only as receipts (the old "set total paid" PATCH /:id is removed)
router.get('/:id/receipts', asyncHandler(receipts.getPaymentReceipts));
router.post('/:id/receipts', asyncHandler(receipts.addReceipt));

module.exports = router;
