const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const rules = require('../controllers/ruleController');

const router = express.Router();

router.get('/', asyncHandler(rules.getRules));
router.post('/', asyncHandler(rules.createRule));
router.put('/:id', asyncHandler(rules.updateRule));
router.delete('/:id', asyncHandler(rules.deleteRule));

module.exports = router;
