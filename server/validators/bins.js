const NAME_MAX = 40;
const STATUSES = ['full', 'half', 'empty'];

// Copies only the fields a client may set. Anything else, such as owner or _id, is dropped.
function pickBinFields(body) {
  const out = {};
  if (body.name !== undefined) out.name = body.name;
  if (body.status !== undefined) out.status = body.status;
  if (body.usageRate !== undefined) out.usageRate = body.usageRate;
  return out;
}

// Returns an error message, or null if the input is valid.
function validateBinInput(input, { creating }) {
  if ((creating || input.name !== undefined)) {
    if (typeof input.name !== 'string' || !input.name.trim()) return 'Name is required';
    if (input.name.trim().length > NAME_MAX) return `Name must be ${NAME_MAX} characters or fewer`;
  }
  if (input.status !== undefined && !STATUSES.includes(input.status)) {
    return 'Status must be full, half, or empty';
  }
  if (input.usageRate !== undefined) {
    const r = input.usageRate;
    if (typeof r !== 'number' || !Number.isInteger(r) || r < 0 || r > 100) {
      return 'Usage rate must be a whole number from 0 to 100';
    }
  }
  return null;
}

module.exports = { pickBinFields, validateBinInput };