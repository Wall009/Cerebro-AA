const required = (k, fallback) => {
  const v = process.env[k] ?? fallback;
  if (v === undefined) throw new Error(`Variável de ambiente ${k} é obrigatória`);
  return v;
};
module.exports = {
  databaseUrl: () => required('DATABASE_URL'),
  jwtSecret: () => required('JWT_SECRET'),
  cpfSecret: () => required('CPF_SECRET'),          // 32+ chars, nunca trocar depois de usar
  appUrl: () => process.env.APP_URL || 'http://localhost:3000',
  n8nWebhook: () => process.env.N8N_WEBHOOK_URL || '',
  tokenHoras: () => Number(process.env.PRIMEIRO_ACESSO_HORAS || 72),
  cookieSecure: () => process.env.NODE_ENV === 'production',
};
module.exports.uploadDir = () => process.env.UPLOAD_DIR || require('path').join(__dirname, '..', 'uploads');
