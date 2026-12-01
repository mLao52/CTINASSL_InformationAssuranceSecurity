const mongoose = require('mongoose');

const binSchema = new mongoose.Schema(
  {
    // Every bin belongs to one user. Routes filter by this field so users can't see or change each other's bins.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    status: { type: String, enum: ['full', 'half', 'empty'], default: 'empty' },
    usageRate: { type: Number, min: 0, max: 100, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Bin', binSchema);