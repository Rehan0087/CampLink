const sanitizeSqlCommentLabel = (label) => String(label ?? '').trim().replace(/\*\//g, '* /');

const withSqlComment = (label, sql) => {
  const safeLabel = sanitizeSqlCommentLabel(label);
  const sqlText = String(sql ?? '');
  if (!safeLabel) return sqlText;

  // Avoid double-prefixing if the query already has a leading SQL comment.
  if (/^\s*(?:--|\/\*)/.test(sqlText)) return sqlText;

  return `/* ${safeLabel} */\n${sqlText}`;
};

module.exports = { withSqlComment };

