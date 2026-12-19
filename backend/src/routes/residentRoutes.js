const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const residents = require('../controllers/residentController');

const router = express.Router();

router.get('/', asyncHandler(residents.getResidents));
router.get('/:id', asyncHandler(residents.getResidentById));
router.post('/', asyncHandler(residents.createResident));
router.put('/:id', asyncHandler(residents.updateResident));
router.patch('/:id/leave', asyncHandler(residents.markAsLeft));

module.exports = router;
