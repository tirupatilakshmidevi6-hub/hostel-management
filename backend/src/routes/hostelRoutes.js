const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const hostel = require('../controllers/hostelController');

const router = express.Router();

router.post('/', asyncHandler(hostel.createHostel));
router.put('/', asyncHandler(hostel.updateHostel));

module.exports = router;
