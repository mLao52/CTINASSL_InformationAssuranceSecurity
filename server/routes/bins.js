const express = require('express');
const Bin = require('../models/Bin');
const { requireAuthApi } = require('../middleware/requireAuth');
const { pickBinFields, validateBinInput } = require('../validators/bins');

const router = express.Router();

// Every bin route requires a valid session.
router.use(requireAuthApi);

const ID_RE = /^[a-f\d]{24}$/i;

// Starting data for a new user, taken from the screenshot. Bins 7 to 9 are placeholders.
const SAMPLE_BINS = [
  { name: 'TRASHBIN 1', status: 'half', usageRate: 39 },
  { name: 'TRASHBIN 2', status: 'empty', usageRate: 9 },
  { name: 'TRASHBIN 3', status: 'full', usageRate: 27 },
  { name: 'TRASHBIN 4', status: 'full', usageRate: 44 },
  { name: 'TRASHBIN 5', status: 'empty', usageRate: 15 },
  { name: 'TRASHBIN 6', status: 'half', usageRate: 30 },
  { name: 'TRASHBIN 7', status: 'empty', usageRate: 22 },
  { name: 'TRASHBIN 8', status: 'half', usageRate: 18 },
  { name: 'TRASHBIN 9', status: 'empty', usageRate: 4 },
];

// Only these fields leave the server. owner and internal fields stay private.
function toDto(bin) {
  return {
    _id: bin._id,
    name: bin.name,
    status: bin.status,
    usageRate: bin.usageRate,
    updatedAt: bin.updatedAt,
  };
}

function bodyOf(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
}

// READ (list). If the user has no bins yet, the sample set is inserted first.
router.get('/', async (req, res, next) => {
  try {
    const find = () => Bin.find({ owner: req.user._id }).sort({ name: 1 }).lean();
    let bins = await find();
    if (bins.length === 0) {
      await Bin.insertMany(SAMPLE_BINS.map((b) => ({ ...b, owner: req.user._id })));
      bins = await find();
    }
    res.json({ bins: bins.map(toDto) });
  } catch (err) {
    next(err);
  }
});

// CREATE
router.post('/', async (req, res, next) => {
  try {
    const input = pickBinFields(bodyOf(req));
    const error = validateBinInput(input, { creating: true });
    if (error) return res.status(400).json({ error });

    const bin = await Bin.create({
      name: input.name.trim(),
      status: input.status,
      usageRate: input.usageRate,
      owner: req.user._id,
    });
    res.status(201).json({ bin: toDto(bin) });
  } catch (err) {
    next(err);
  }
});

// READ (one)
router.get('/:id', async (req, res, next) => {
  try {
    if (!ID_RE.test(req.params.id)) return res.status(400).json({ error: 'Invalid bin id' });

    const bin = await Bin.findOne({ _id: req.params.id, owner: req.user._id }).lean();
    if (!bin) return res.status(404).json({ error: 'Bin not found' });
    res.json({ bin: toDto(bin) });
  } catch (err) {
    next(err);
  }
});

// UPDATE (partial)
router.patch('/:id', async (req, res, next) => {
  try {
    if (!ID_RE.test(req.params.id)) return res.status(400).json({ error: 'Invalid bin id' });

    const input = pickBinFields(bodyOf(req));
    if (Object.keys(input).length === 0) {
      return res.status(400).json({ error: 'Send at least one of: name, status, usageRate' });
    }
    const error = validateBinInput(input, { creating: false });
    if (error) return res.status(400).json({ error });
    if (input.name !== undefined) input.name = input.name.trim();

    const bin = await Bin.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { $set: input },
      { new: true, runValidators: true }
    ).lean();
    if (!bin) return res.status(404).json({ error: 'Bin not found' });
    res.json({ bin: toDto(bin) });
  } catch (err) {
    next(err);
  }
});

// DELETE
router.delete('/:id', async (req, res, next) => {
  try {
    if (!ID_RE.test(req.params.id)) return res.status(400).json({ error: 'Invalid bin id' });

    const result = await Bin.deleteOne({ _id: req.params.id, owner: req.user._id });
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Bin not found' });
    res.json({ message: 'Bin deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;