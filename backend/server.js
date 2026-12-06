const http = require('http');
const app = require('./app');
const { resetTmpDir } = require('./utils/files');

const port = parseInt(process.env.PORT || '3000', 10);

resetTmpDir(); // restes d'envois interrompus

const server = http.createServer(app);

// Une vidéo peut mettre longtemps à monter : la limite par défaut de Node (5 min) est trop courte.
server.requestTimeout = 30 * 60 * 1000;

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Le port ${port} est déjà utilisé.` : error);
  process.exit(1);
});
server.listen(port, () => console.log('Listening on port ' + port));
