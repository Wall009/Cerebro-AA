const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');

function criarApp() {
  const app = express();
  app.set('trust proxy', 1);   // atrás do proxy do EasyPanel
  app.use(helmet());
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.get('/favicon.ico', (req, res) => res.status(204).end());
  app.get('/api/saude', (req, res) => res.json({ ok: true }));
  app.use('/api', require('./routes/certificados'));   // antes dos demais: tem rota pública (/api/validar)
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/colaboradores', require('./routes/colaboradores'));
  app.use('/api/importacao', require('./routes/importacao'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api/rh', require('./routes/progresso'));
  app.use('/api', require('./routes/treinamento'));
  app.get(['/validar', '/validar/:codigo'], (q, r) => r.sendFile(path.join(__dirname, '..', 'public', 'validar.html')));
  app.get('/primeiro-acesso', (q, r) => r.sendFile(path.join(__dirname, '..', 'public', 'primeiro-acesso.html')));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use((req, res) => res.status(404).json({ erro: 'Não encontrado' }));
  app.use((err, req, res, next) => { console.error(err); res.status(500).json({ erro: 'Erro interno' }); });
  return app;
}
module.exports = criarApp;
