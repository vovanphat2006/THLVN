const crypto = require('crypto');

const TOKEN_PREFIX = 'SQAS1';

/**
 * Tạo chuỗi HMAC-SHA256 rút gọn (base64url) để giữ mã QR gọn, dễ quét bằng camera.
 */
function signParts(data, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url')
    .slice(0, 24);
}

/**
 * Sinh payload mã QR động gắn với buổi học và mốc thời gian hết hạn.
 * @param {object} params
 * @param {number|string} params.sessionId
 * @param {number} [params.rotationSeconds=45]
 * @param {string} params.secret
 * @param {number} [params.nowMs=Date.now()]
 * @param {string} [params.nonce]
 */
function generateQrPayload({
  sessionId,
  rotationSeconds = 45,
  secret,
  nowMs = Date.now(),
  nonce,
}) {
  if (!sessionId || !secret) {
    throw new Error('sessionId và secret là bắt buộc để sinh mã QR');
  }
  const ttlSeconds =
    Number.isFinite(Number(rotationSeconds)) && Number(rotationSeconds) >= 30 && Number(rotationSeconds) <= 60
      ? Math.floor(Number(rotationSeconds))
      : 45;

  const iat = Math.floor(nowMs);
  const exp = iat + ttlSeconds * 1000;
  const tokenNonce = nonce || crypto.randomBytes(6).toString('hex');
  const base = `${TOKEN_PREFIX}.${sessionId}.${iat}.${exp}.${tokenNonce}`;
  const sig = signParts(base, secret);
  const token = `${base}.${sig}`;

  return {
    token,
    sessionId: Number(sessionId),
    issuedAt: iat,
    expiresAt: exp,
    rotationSeconds: ttlSeconds,
  };
}

/**
 * Xác thực chuỗi mã QR động do sinh viên quét.
 * Trả về { valid: true, sessionId, issuedAt, expiresAt, nonce }
 * hoặc { valid: false, reason: 'invalid' | 'expired', message }
 */
function verifyQrPayload({ token, secret, nowMs = Date.now() }) {
  if (!token || typeof token !== 'string' || !secret) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Mã QR không hợp lệ',
    };
  }

  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 6) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Mã QR không hợp lệ',
    };
  }

  const [prefix, sessionIdStr, iatStr, expStr, nonce, sig] = parts;
  if (prefix !== TOKEN_PREFIX) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Mã QR không hợp lệ',
    };
  }

  const sessionId = Number(sessionIdStr);
  const iat = Number(iatStr);
  const exp = Number(expStr);

  if (
    !Number.isInteger(sessionId) ||
    sessionId <= 0 ||
    !Number.isFinite(iat) ||
    !Number.isFinite(exp) ||
    exp <= iat ||
    !nonce ||
    !sig
  ) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Mã QR không hợp lệ',
    };
  }

  const base = `${prefix}.${sessionIdStr}.${iatStr}.${expStr}.${nonce}`;
  const expectedSig = signParts(base, secret);

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Mã QR không hợp lệ',
    };
  }

  if (nowMs > exp) {
    return {
      valid: false,
      reason: 'expired',
      message: 'Mã QR đã hết hạn, vui lòng quét mã mới',
      sessionId,
      issuedAt: iat,
      expiresAt: exp,
    };
  }

  // Không cho phép mã có thời điểm phát hành ở tương lai quá 5s (lệch đồng hồ nhỏ)
  if (iat > nowMs + 5000) {
    return {
      valid: false,
      reason: 'invalid',
      message: 'Mã QR không hợp lệ',
    };
  }

  return {
    valid: true,
    sessionId,
    issuedAt: iat,
    expiresAt: exp,
    nonce,
  };
}

module.exports = {
  TOKEN_PREFIX,
  generateQrPayload,
  verifyQrPayload,
};
