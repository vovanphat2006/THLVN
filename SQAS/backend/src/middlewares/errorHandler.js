const multer = require('multer');

/**
 * Middleware xử lý lỗi tập trung — không trả về chi tiết lỗi nội bộ hay CSDL cho người dùng cuối.
 */
function errorHandler(err, _req, res, _next) {
  if (err && err.message === 'INVALID_EXCEL_FORMAT') {
    return res.status(400).json({
      success: false,
      message: 'File Excel sai định dạng. Vui lòng chọn tệp .xlsx, .xls hoặc .csv.',
    });
  }

  if (err && err.message === 'INVALID_ATTACHMENT_FORMAT') {
    return res.status(400).json({
      success: false,
      message: 'Tệp đính kèm chỉ hỗ trợ định dạng PDF, JPG hoặc PNG.',
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Dung lượng tệp vượt quá giới hạn tối đa cho phép (tối đa 10MB).',
      });
    }
    return res.status(400).json({
      success: false,
      message: 'Không thể tải tệp lên. Vui lòng thử lại.',
    });
  }

  if (err && err.statusCode) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  // Log lỗi nội bộ trên server console để debug, không lộ ra response
  console.error('[SQAS Error]', err && err.message ? err.message : err);

  return res.status(500).json({
    success: false,
    message: 'Hệ thống gặp sự cố xử lý. Vui lòng thử lại sau.',
  });
}

module.exports = errorHandler;
