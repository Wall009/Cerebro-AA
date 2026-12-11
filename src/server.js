const criarApp = require('./app');
const migrate = require('./migrate');
(async () => {
  await migrate();
  const port = process.env.PORT || 3000;
  criarApp().listen(port, () => console.log(`Cérebro AA rodando na porta ${port}`));
})().catch((e) => { console.error(e); process.exit(1); });
