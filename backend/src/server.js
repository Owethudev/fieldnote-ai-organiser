import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createOrganizer } from './organizer.js';
import { createRepository } from './repository.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 4000);
const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/innoverse_notes';
try {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');
  const organize = createOrganizer({
    model:process.env.OLLAMA_MODEL ?? 'qwen2.5:3b',
    timeoutMs:Number(process.env.OLLAMA_TIMEOUT_MS ?? 60000),
  });
  mongoose.set('bufferCommands', false);
  await mongoose.connect(uri, { serverSelectionTimeoutMS:5000 });
  const app = createApp({ repository:createRepository(), organize, frontendOrigin:process.env.FRONTEND_ORIGIN });
  const server = app.listen(port, host, () => console.log('Notes API listening on ' + host + ':' + port));
  server.on('error', async () => {
    console.error('Could not listen on the configured API host and port.');
    await mongoose.disconnect();
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close(async () => mongoose.disconnect()));
} catch {
  console.error('Could not start the notes API. Check MongoDB and the backend environment configuration.');
  await mongoose.disconnect();
  process.exitCode = 1;
}
