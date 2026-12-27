const mongoose = require('mongoose');

/**
 * A product photo uploaded by an admin, stored in MongoDB itself: the cloud
 * host's disk is read-only or wiped on restart, so files there would not last.
 * Photos are re-encoded to a 600 px square JPEG first (tens of KB each).
 * Served by GET /api/photos/u/:id.
 */
const photoSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, default: 'image/jpeg' },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Photo', photoSchema);
