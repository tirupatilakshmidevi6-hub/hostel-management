const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const receipts = require('../controllers/receiptController');

const router = express.Router();

// '/next-number' must come before '/:id'
router.get('/next-number', asyncHandler(receipts.getNextNumber));
router.get('/:id', asyncHandler(receipts.getReceipt));
router.patch('/:id/cancel', asyncHandler(receipts.cancelReceipt));

module.exports = router;
