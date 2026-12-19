const express = require('express');
const { asyncHandler } = require('../utils/helpers');
const rooms = require('../controllers/roomController');

const router = express.Router();

router.get('/', asyncHandler(rooms.getRooms));
router.get('/:id', asyncHandler(rooms.getRoomById));
router.post('/', asyncHandler(rooms.createRoom));
router.put('/:id', asyncHandler(rooms.updateRoom));
router.delete('/:id', asyncHandler(rooms.deleteRoom));

module.exports = router;
