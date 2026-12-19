// Superadmin-only routes (app.js puts requireRole('superadmin') in front of this router).
const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const admin = require('../controllers/adminController');
const hostels = require('../controllers/adminHostelController');

const router = express.Router();

router.get('/stats', asyncHandler(admin.getStats));

// Owners (all user accounts)
router.get('/owners', asyncHandler(admin.getOwners));
router.post('/owners', asyncHandler(admin.createOwner));
router.get('/owners/:id', asyncHandler(admin.getOwnerById));
router.put('/owners/:id', asyncHandler(admin.updateOwner));
router.delete('/owners/:id', asyncHandler(admin.deleteOwner));
router.patch('/owners/:id/status', asyncHandler(admin.updateOwnerStatus));
router.patch('/owners/:id/role', asyncHandler(admin.updateOwnerRole));
router.post('/owners/:id/password', asyncHandler(admin.setOwnerPassword));

// Hostels
router.get('/hostels', asyncHandler(hostels.getHostels));
router.post('/hostels', asyncHandler(hostels.createHostel));
router.get('/hostels/:id', asyncHandler(hostels.getHostelById));
router.put('/hostels/:id', asyncHandler(hostels.updateHostel));
router.delete('/hostels/:id', asyncHandler(hostels.deleteHostel));

module.exports = router;
