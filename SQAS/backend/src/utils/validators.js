const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{8,15}$/;

function isNonEmpty(val) {
  return typeof val === 'string' ? val.trim().length > 0 : val !== null && val !== undefined;
}

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

function isValidPhone(phone) {
  if (!phone || String(phone).trim() === '') return true; // optional
  return PHONE_REGEX.test(String(phone).trim());
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

module.exports = {
  isNonEmpty,
  isValidEmail,
  isValidPhone,
  sanitizeUser,
};
