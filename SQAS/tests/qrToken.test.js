const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { generateQrPayload, verifyQrPayload } = require('../backend/src/utils/qrToken');

const SECRET = 'test_qr_hmac_secret_sqas_2026';

describe('Hàm sinh và kiểm tra mã QR động (qrToken)', () => {
  it('sinh mã QR hợp lệ với chu kỳ mặc định 45 giây và xác thực thành công trong thời hạn', () => {
    const t0 = 1765000000000;
    const qr = generateQrPayload({
      sessionId: 12,
      rotationSeconds: 45,
      secret: SECRET,
      nowMs: t0,
    });

    assert.equal(qr.sessionId, 12);
    assert.equal(qr.rotationSeconds, 45);
    assert.equal(qr.expiresAt - qr.issuedAt, 45000);

    // Quét tại giây thứ 20 -> hợp lệ
    const res = verifyQrPayload({
      token: qr.token,
      secret: SECRET,
      nowMs: t0 + 20_000,
    });
    assert.equal(res.valid, true);
    assert.equal(res.sessionId, 12);
  });

  it('từ chối mã QR đã hết hạn sau 45 giây', () => {
    const t0 = 1765000000000;
    const qr = generateQrPayload({
      sessionId: 12,
      rotationSeconds: 45,
      secret: SECRET,
      nowMs: t0,
    });

    const res = verifyQrPayload({
      token: qr.token,
      secret: SECRET,
      nowMs: t0 + 46_000,
    });
    assert.equal(res.valid, false);
    assert.equal(res.reason, 'expired');
    assert.equal(res.message, 'Mã QR đã hết hạn, vui lòng quét mã mới');
  });

  it('từ chối mã QR bị chỉnh sửa chữ ký hoặc sai định dạng', () => {
    const t0 = 1765000000000;
    const qr = generateQrPayload({
      sessionId: 12,
      rotationSeconds: 45,
      secret: SECRET,
      nowMs: t0,
    });

    const tampered = qr.token.replace('.12.', '.99.');
    const resTampered = verifyQrPayload({ token: tampered, secret: SECRET, nowMs: t0 + 5000 });
    assert.equal(resTampered.valid, false);
    assert.equal(resTampered.reason, 'invalid');
    assert.equal(resTampered.message, 'Mã QR không hợp lệ');

    const resMalformed = verifyQrPayload({ token: 'NOT_A_VALID_QR', secret: SECRET, nowMs: t0 });
    assert.equal(resMalformed.valid, false);
    assert.equal(resMalformed.reason, 'invalid');
  });

  it('hỗ trợ cấu hình thời gian đổi mã trong khoảng 30–60 giây và mặc định 45 giây nếu ngoài khoảng', () => {
    const t0 = 1765000000000;
    const qr30 = generateQrPayload({ sessionId: 5, rotationSeconds: 30, secret: SECRET, nowMs: t0 });
    assert.equal(qr30.rotationSeconds, 30);
    assert.equal(qr30.expiresAt - qr30.issuedAt, 30000);

    const qrOutOfRange = generateQrPayload({ sessionId: 5, rotationSeconds: 120, secret: SECRET, nowMs: t0 });
    assert.equal(qrOutOfRange.rotationSeconds, 45);
  });
});
