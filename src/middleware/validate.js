const { AppError } = require('./errorHandler');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(email) {
  if (typeof email !== 'string') {
    throw new AppError(400, 'Email is required.');
  }
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    throw new AppError(400, 'Please enter a valid email address.');
  }
  return normalized;
}

function validateString(value, fieldName, { min = 1, max = 500, required = true } = {}) {
  if (value === undefined || value === null || String(value).trim() === '') {
    if (!required) return '';
    throw new AppError(400, `${fieldName} is required.`);
  }
  const cleaned = String(value).trim();
  if (cleaned.length < min) {
    throw new AppError(400, `${fieldName} must be at least ${min} characters.`);
  }
  if (cleaned.length > max) {
    throw new AppError(400, `${fieldName} must be at most ${max} characters.`);
  }
  return cleaned;
}

function validatePassword(password, fieldName = 'Password') {
  if (typeof password !== 'string' || password.length < 8) {
    throw new AppError(400, `${fieldName} must be at least 8 characters long.`);
  }
  if (password.length > 128) {
    throw new AppError(400, `${fieldName} must be at most 128 characters long.`);
  }
  return password;
}

function validatePositiveInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new AppError(400, `${fieldName} must be a positive whole number.`);
  }
  return num;
}

function validateNonNegativeInt(value, fieldName) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new AppError(400, `${fieldName} must be a non-negative whole number.`);
  }
  return num;
}

function parsePriceToCents(body) {
  if (body.priceCents !== undefined && body.priceCents !== null && body.priceCents !== '') {
    return validateNonNegativeInt(Number(body.priceCents), 'Price (cents)');
  }
  if (body.price !== undefined && body.price !== null && body.price !== '') {
    const num = Number(body.price);
    if (!Number.isFinite(num) || num < 0) {
      throw new AppError(400, 'Price must be a valid non-negative number.');
    }
    return Math.round(num * 100);
  }
  throw new AppError(400, 'Product price is required.');
}

function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

module.exports = {
  validateEmail,
  validateString,
  validatePassword,
  validatePositiveInt,
  validateNonNegativeInt,
  parsePriceToCents,
  slugify,
};

